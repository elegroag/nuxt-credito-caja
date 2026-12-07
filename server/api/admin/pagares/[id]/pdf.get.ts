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
    const { buffer, contentType, filename } = await apiKiaiPagares().descargarPdfPagare(id);
    setResponseHeaders(event, {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(buffer.length)
    });
    return buffer;
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string };
    throw createError({
      statusCode: err.statusCode || 502,
      statusMessage: err.message || "Error descargando PDF del pagaré en KIAI"
    });
  }
});
