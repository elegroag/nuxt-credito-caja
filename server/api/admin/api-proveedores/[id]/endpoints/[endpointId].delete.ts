import type { H3Event } from "h3";
import { defineEventHandler, getRouterParam, setResponseStatus } from "h3";
import apiProveedoresService from "~~/server/services/admin/api-proveedores.service";
import { requireApiProveedoresManage } from "~~/server/utils/api-proveedores-auth";
import { CustomResponse } from "~~/server/utils/customResponse";

export default defineEventHandler(async (event: H3Event) => {
  try {
    await requireApiProveedoresManage(event);
    const proveedorId = Number(getRouterParam(event, "id"));
    const endpointId = Number(getRouterParam(event, "endpointId"));
    if (
      !Number.isFinite(proveedorId)
      || proveedorId <= 0
      || !Number.isFinite(endpointId)
      || endpointId <= 0
    ) {
      setResponseStatus(event, 400);
      return CustomResponse.error("ID inválido", "Error de validación");
    }

    await apiProveedoresService().deleteEndpoint(proveedorId, endpointId);
    return CustomResponse.success(null, "Endpoint eliminado.");
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string };
    const status = Number(err?.statusCode || 502);
    setResponseStatus(event, Number.isFinite(status) ? status : 502);
    return CustomResponse.error(err?.message || "Error al eliminar endpoint", "Error");
  }
});
