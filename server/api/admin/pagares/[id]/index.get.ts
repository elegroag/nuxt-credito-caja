import apiKiaiPagares from "~~/server/services/api-kiai-pagares";

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: "ID de pagaré no proporcionado"
    });
  }

  try {
    const data = await apiKiaiPagares().obtenerPagare(id);
    return {
      success: true,
      data
    };
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string };
    throw createError({
      statusCode: err.statusCode || 502,
      statusMessage: err.message || "Error consultando detalle del pagaré en KIAI"
    });
  }
});
