import prisma from "~~/lib/prisma";
import type { KiaiPagareDetalle } from "~~/shared/types/kiai-pagares";
import { loggerService } from "~~/server/utils/logger.service";

const Log = loggerService();

export interface SincronizarPagareResult {
  estadoAnterior: string
  estado: string
  cambioEstado: boolean
}

/**
 * Persiste el detalle KIAI en `pagares_emitidos` (estado, metadatos, respuesta, ultima_consulta).
 * No altera `solicitudes_credito.estado`.
 */
export async function sincronizarPagareEmitido(
  pagareDbId: bigint,
  detalle: KiaiPagareDetalle,
  estadoAnterior: string
): Promise<SincronizarPagareResult> {
  const now = new Date();
  const estado = detalle.estado || estadoAnterior;

  await prisma.pagares_emitidos.update({
    where: { id: pagareDbId },
    data: {
      estado,
      numero: detalle.numero ?? undefined,
      nombre: detalle.nombre ?? undefined,
      metodo_firma: detalle.metodoFirma ?? undefined,
      respuesta: detalle as unknown as object,
      ultima_consulta: now,
      updated_at: now
    }
  });

  const cambioEstado = estado !== estadoAnterior;
  if (cambioEstado) {
    await Log.info("pagares: estado sincronizado con KIAI", {
      pagare_db_id: String(pagareDbId),
      kiai_pagare_id: detalle.id,
      estadoAnterior,
      estado
    });
  }

  return { estadoAnterior, estado, cambioEstado };
}
