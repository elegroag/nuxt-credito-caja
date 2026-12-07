import { pagareSolicitudService } from "~~/server/services/admin/pagare-solicitud.service";

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id")?.trim();
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: "ID de solicitud no proporcionado" });
  }

  const query = getQuery(event);
  const refresh = query.refresh === "1" || query.refresh === "true";

  const data = await pagareSolicitudService.obtenerEstado(id, refresh);
  return {
    success: true,
    data
  };
});
