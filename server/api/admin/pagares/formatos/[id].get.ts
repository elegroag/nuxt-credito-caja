import apiKiaiPagares from "~~/server/services/api-kiai-pagares";

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id")?.trim();
  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: "ID de formato requerido"
    });
  }

  const query = getQuery(event);
  const forceRefresh = query.refresh === "1" || query.refresh === "true";

  try {
    const data = await apiKiaiPagares().obtenerFormato(id, forceRefresh);
    return {
      success: true,
      data
    };
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string };
    throw createError({
      statusCode: err.statusCode || 502,
      statusMessage: err.message || "Error consultando detalle del formato de pagaré en KIAI"
    });
  }
});
