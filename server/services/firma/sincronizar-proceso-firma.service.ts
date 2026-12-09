import prisma from "~~/lib/prisma";
import type { KiaiProcessDetail } from "~~/server/services/api-kiai";
import { mapEstadoSolicitud } from "~~/server/services/firma/kiai-firmado.mapper";
import { loggerService } from "~~/server/utils/logger.service";

const Log = loggerService();

export interface SincronizarProcesoFirmaResult {
  /** Estado KIAI del proceso tras sincronizar */
  estadoProceso: string
  /** Nuevo estado de la solicitud si hubo transición; null si el proceso sigue abierto o ya no estaba PENDIENTE_FIRMADO */
  estadoSolicitud: string | null
}

/**
 * Persiste el detalle KIAI en `procesos_firma` y, si el estado es final,
 * cierra la solicitud en `PENDIENTE_FIRMADO` (+ timeline automático).
 * Usado por el job cron y por `consultarEstado` on-demand.
 */
export async function sincronizarProcesoFirma(
  procesoDbId: bigint,
  numeroSolicitud: string,
  detalle: KiaiProcessDetail
): Promise<SincronizarProcesoFirmaResult> {
  const now = new Date();
  const final = mapEstadoSolicitud(detalle.status);
  let estadoSolicitud: string | null = null;

  await prisma.$transaction(async (tx) => {
    await tx.procesos_firma.update({
      where: { id: procesoDbId },
      data: {
        estado: detalle.status,
        completado_en: detalle.completedAt ? new Date(detalle.completedAt) : null,
        ultima_consulta: now,
        respuesta: JSON.parse(JSON.stringify(detalle)),
        updated_at: now
      }
    });

    if (!final) return;

    const { count } = await tx.solicitudes_credito.updateMany({
      where: { numero_solicitud: numeroSolicitud, estado: "PENDIENTE_FIRMADO" },
      data: { estado: final.estado, updated_at: now }
    });
    if (count === 0) return;

    estadoSolicitud = final.estado;

    await tx.solicitud_timeline.create({
      data: {
        solicitud_id: numeroSolicitud,
        estado: final.estado,
        fecha: now,
        detalle: `${final.detalle} Proceso: ${detalle.id}`,
        automatico: true
      }
    });
  });

  if (estadoSolicitud) {
    await Log.info("firmas: solicitud sincronizada con KIAI", {
      numero_solicitud: numeroSolicitud,
      status: detalle.status,
      estado: estadoSolicitud
    });
  }

  return {
    estadoProceso: detalle.status,
    estadoSolicitud
  };
}
