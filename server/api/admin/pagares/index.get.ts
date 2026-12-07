import apiKiaiPagares from "~~/server/services/api-kiai-pagares";
import type { KiaiPagareEstado } from "~~/shared/types/kiai-pagares";

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const top = Number(query.$top ?? query.top ?? 20);
  const skip = Number(query.$skip ?? query.skip ?? 0);
  const estado = String(query.estado || "").trim() as KiaiPagareEstado | "";
  const buscar = String(query.buscar || "").trim();

  try {
    const data = await apiKiaiPagares().listarPagares({
      top,
      skip,
      estado: estado || undefined,
      buscar: buscar || undefined
    });
    return {
      success: true,
      data
    };
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string };
    throw createError({
      statusCode: err.statusCode || 502,
      statusMessage: err.message || "Error listando pagarés en KIAI"
    });
  }
});
