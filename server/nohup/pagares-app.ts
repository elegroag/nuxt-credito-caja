import "dotenv/config";
import prisma from "~~/lib/prisma";
import apiKiaiPagares from "~~/server/services/api-kiai-pagares";
import { sincronizarPagareEmitido } from "~~/server/services/firma/sincronizar-pagare.service";
import { documentosPagaresService } from "~~/server/services/firma/documentos-pagares.service";
import { loggerService } from "~~/server/utils/logger.service";
import { KIAI_PAGARE_ESTADOS_VIGENTES } from "~~/shared/types/kiai-pagares";

/**
 * Job one-shot: sincroniza pagarés emitidos con KIAI y descarga PDFs firmados.
 * Pensado para el contenedor Compose `pagares` (intervalo en el entrypoint).
 */
const Log = loggerService();

let shuttingDown = false;

async function sincronizarPendientes(): Promise<void> {
  const pendientes = await prisma.pagares_emitidos.findMany({
    where: { estado: { in: [...KIAI_PAGARE_ESTADOS_VIGENTES] } },
    orderBy: { id: "asc" },
    select: {
      id: true,
      solicitud_id: true,
      kiai_pagare_id: true,
      estado: true
    }
  });

  await Log.info("pagares: ciclo de sync iniciado", { total: pendientes.length });
  if (pendientes.length === 0) return;

  const api = apiKiaiPagares();

  for (const pagare of pendientes) {
    if (shuttingDown) break;

    try {
      const detalle = await api.obtenerPagare(pagare.kiai_pagare_id);
      const sync = await sincronizarPagareEmitido(pagare.id, detalle, pagare.estado);
      await Log.info("pagares: sync OK", {
        solicitud_id: pagare.solicitud_id,
        kiai_pagare_id: pagare.kiai_pagare_id,
        estado: sync.estado,
        cambioEstado: sync.cambioEstado
      });
    } catch (error: unknown) {
      const err = error as Error;
      await Log.error("pagares: sync falló", {
        solicitud_id: pagare.solicitud_id,
        kiai_pagare_id: pagare.kiai_pagare_id,
        error: err?.message || "Unknown"
      });
    }
  }

  await Log.info("pagares: ciclo de sync finalizado", { consultados: pendientes.length });
}

async function descargarDocumentos(): Promise<void> {
  const api = apiKiaiPagares();
  const pendientes = await documentosPagaresService.pendientes();
  if (pendientes.length === 0) return;

  await Log.info("pagares: descarga de PDF iniciada", { procesos: pendientes.length });

  for (const pagare of pendientes) {
    if (shuttingDown) break;

    try {
      const resultado = await documentosPagaresService.descargar(api, pagare);
      await Log.info("pagares: PDF procesado", {
        solicitud_id: pagare.solicitud_id,
        kiai_pagare_id: pagare.kiai_pagare_id,
        ...resultado
      });
    } catch (error: unknown) {
      const err = error as Error;
      await Log.error("pagares: error guardando PDF", {
        solicitud_id: pagare.solicitud_id,
        kiai_pagare_id: pagare.kiai_pagare_id,
        error: err?.message || "Unknown"
      });
    }
  }
}

async function runOnce(): Promise<void> {
  await Log.info("pagares: job KIAI iniciado");

  try {
    await sincronizarPendientes();
  } catch (error: unknown) {
    const err = error as Error;
    await Log.error("pagares: error en sync", { error: err?.message || "Unknown" });
    throw error;
  }

  try {
    await descargarDocumentos();
  } catch (error: unknown) {
    const err = error as Error;
    await Log.error("pagares: error en descarga", { error: err?.message || "Unknown" });
    throw error;
  }

  await Log.info("pagares: job KIAI finalizado");
}

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  await Log.info("pagares: señal recibida, cerrando job", { signal });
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
    await Log.error("pagares: error fatal", { error: err?.message || "Unknown" });
    await prisma.$disconnect();
    process.exit(1);
  });
