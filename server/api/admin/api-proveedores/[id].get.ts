import type { H3Event } from "h3";
import { defineEventHandler, getRouterParam, setResponseStatus } from "h3";
import apiProveedoresService from "~~/server/services/admin/api-proveedores.service";
import { CustomResponse } from "~~/server/utils/customResponse";

export default defineEventHandler(async (event: H3Event) => {
  try {
    const idParam = getRouterParam(event, "id");
    const id = Number(idParam);
    if (!Number.isFinite(id) || id <= 0) {
      setResponseStatus(event, 400);
      return CustomResponse.error("ID inválido", "Error de validación");
    }

    const data = await apiProveedoresService().getProveedorById(id);
    return CustomResponse.success(data, "Proveedor obtenido.");
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string };
    const status = Number(err?.statusCode || 502);
    setResponseStatus(event, Number.isFinite(status) ? status : 502);
    return CustomResponse.error(
      err?.message || "Error al obtener proveedor",
      "Error"
    );
  }
});
