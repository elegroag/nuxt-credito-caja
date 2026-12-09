import "dotenv/config";
import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import prisma from "~~/lib/prisma";
import apiKiai from "~~/server/services/api-kiai";
import { KIAI_PROVEEDOR } from "~~/server/services/firma/kiai-firmado.mapper";
import { sincronizarProcesoFirma } from "~~/server/services/firma/sincronizar-proceso-firma.service";
import { documentosFirmadosService } from "~~/server/services/firma/documentos-firmados.service";
import { loggerService } from "~~/server/utils/logger.service";
import type { SolicitudFirmaWorkerData, SolicitudFirmaWorkerResult } from "./lib/types";

/**
 * Job one-shot de sincronización KIAI (pensado para crontab cada 5 min).
 * No usa loop interno ni webhooks: una corrida consulta pendientes, sincroniza
 * y descarga PDFs; luego sale. Solo procesos reales (`simulado = false`).
 */
const Log = loggerService();
const WORKER_PATH = fileURLToPath(new URL("./workers/consultar-firma.worker.ts", import.meta.url));

let shuttingDown = false;

function runWorker(workerData: SolicitudFirmaWorkerData): Promise<SolicitudFirmaWorkerResult> {
  return new Promise((resolve, reject) => {
    let settled = false;

    const worker = new Worker(WORKER_PATH, {
      workerData,
      execArgv: ["--import", "tsx"]
    });

    worker.on("message", (result: SolicitudFirmaWorkerResult) => {
      settled = true;
      resolve(result);
    });

    worker.on("error", (error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    });

    worker.on("exit", (code) => {
      if (!settled && code !== 0) {
        settled = true;
        reject(new Error(`Worker detenido con código ${code}`));
      }
    });
  });
}

async function procesarSolicitudesPendientes(): Promise<void> {
  const solicitudes = await prisma.solicitudes_credito.findMany({
    where: { estado: "PENDIENTE_FIRMADO" },
    select: {
      numero_solicitud: true,
      firmantes_solicitud: { select: { id: true } },
      procesos_firma: {
        where: { proveedor: KIAI_PROVEEDOR, simulado: false },
        orderBy: { id: "desc" },
        take: 1,
        select: { id: true, proceso_id: true }
      }
    }
  });

  const pendientes = solicitudes.filter((s) => s.procesos_firma[0]);
  const sinProceso = solicitudes.filter((s) => !s.procesos_firma[0]).map((s) => s.numero_solicitud);

  await Log.info("firmas: ciclo iniciado", {
    total: solicitudes.length,
    aConsultar: pendientes.length
  });
  if (sinProceso.length > 0) {
    await Log.warn("firmas: solicitudes PENDIENTE_FIRMADO sin proceso KIAI real", {
      solicitudes: sinProceso
    });
  }
  if (pendientes.length === 0) return;

  let accessToken: string;
  try {
    accessToken = await apiKiai().getToken();
  } catch (error: unknown) {
    const err = error as Error;
    await Log.error("firmas: no se pudo obtener token KIAI; se omite el ciclo", {
      error: err?.message || "Unknown"
    });
    return;
  }

  for (const solicitud of pendientes) {
    if (shuttingDown) break;

    const proceso = solicitud.procesos_firma[0]!;

    const workerData: SolicitudFirmaWorkerData = {
      numero_solicitud: solicitud.numero_solicitud,
      proceso_id: proceso.proceso_id,
      firmantesCount: solicitud.firmantes_solicitud.length,
      accessToken
    };

    try {
      const result = await runWorker(workerData);
      await Log.info("firmas: worker completado", {
        numero_solicitud: result.numero_solicitud,
        success: result.success,
        status: result.detalle?.status
      });

      if (result.success && result.detalle) {
        await sincronizarProcesoFirma(proceso.id, solicitud.numero_solicitud, result.detalle);
      }
    } catch (error: unknown) {
      const err = error as Error;
      await Log.error("firmas: worker falló", {
        numero_solicitud: solicitud.numero_solicitud,
        error: err?.message || "Unknown"
      });
    }
  }

  await Log.info("firmas: consulta de pendientes finalizada", {
    consultadas: pendientes.length
  });
}

/** Guarda en storage el documento firmado y el certificado de auditoría de los procesos completados */
async function descargarDocumentosFirmados(): Promise<void> {
  const api = apiKiai();
  const pendientes = await documentosFirmadosService.pendientes();
  if (pendientes.length === 0) return;

  await Log.info("firmas: descarga de documentos firmados iniciada", { procesos: pendientes.length });

  for (const proceso of pendientes) {
    if (shuttingDown) break;

    try {
      const resultado = await documentosFirmadosService.descargar(api, proceso);
      await Log.info("firmas: documentos firmados procesados", {
        numero_solicitud: proceso.solicitud_id,
        proceso_id: proceso.proceso_id,
        ...resultado
      });
    } catch (error: unknown) {
      const err = error as Error;
      await Log.error("firmas: error guardando documentos firmados", {
        numero_solicitud: proceso.solicitud_id,
        proceso_id: proceso.proceso_id,
        error: err?.message || "Unknown"
      });
    }
  }
}

async function runOnce(): Promise<void> {
  await Log.info("firmas: job de consulta KIAI iniciado");

  try {
    await procesarSolicitudesPendientes();
  } catch (error: unknown) {
    const err = error as Error;
    await Log.error("firmas: error en consulta de pendientes", {
      error: err?.message || "Unknown"
    });
    throw error;
  }

  try {
    await descargarDocumentosFirmados();
  } catch (error: unknown) {
    const err = error as Error;
    await Log.error("firmas: error en descarga de documentos firmados", {
      error: err?.message || "Unknown"
    });
    throw error;
  }

  await Log.info("firmas: job de consulta KIAI finalizado");
}

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  await Log.info("firmas: señal recibida, cerrando job", { signal });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

runOnce()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(shuttingDown ? 130 : 0);
  })
  .catch(async (error: unknown) => {
    const err = error as Error;
    await Log.error("firmas: error fatal", { error: err?.message || "Unknown" });
    await prisma.$disconnect();
    process.exit(1);
  });
