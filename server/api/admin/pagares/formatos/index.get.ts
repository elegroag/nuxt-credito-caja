import apiKiaiPagares from "~~/server/services/api-kiai-pagares";

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const forceRefresh = query.refresh === "1" || query.refresh === "true";

  try {
    const data = await apiKiaiPagares().listarFormatos(forceRefresh);
    return {
      success: true,
      data
    };
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string };
    throw createError({
      statusCode: err.statusCode || 502,
      statusMessage: err.message || "Error consultando formatos de pagaré en KIAI"
    });
  }
});
