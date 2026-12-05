import type { H3Event } from "h3";
import {
  defineEventHandler,
  getRouterParam,
  readValidatedBody,
  setResponseStatus
} from "h3";
import { z } from "zod";
import apiProveedoresService from "~~/server/services/admin/api-proveedores.service";
import { requireApiProveedoresManage } from "~~/server/utils/api-proveedores-auth";
import { CustomResponse } from "~~/server/utils/customResponse";
import { API_ENDPOINT_METODOS } from "~~/shared/types/api-proveedores";

const bodySchema = z.object({
  codigo: z.string().min(1).max(60).optional(),
  nombre: z.string().min(1).max(180).optional(),
  url: z.string().min(1).max(255).optional(),
  metodo: z.enum(API_ENDPOINT_METODOS).optional(),
  params: z.unknown().nullable().optional(),
  body_estructura: z.unknown().nullable().optional(),
  client_id: z.string().max(120).nullable().optional(),
  activo: z.boolean().optional()
});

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

    const body = await readValidatedBody(event, bodySchema.parse);
    const data = await apiProveedoresService().updateEndpoint(
      proveedorId,
      endpointId,
      body
    );
    return CustomResponse.success(data, "Endpoint actualizado.");
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string; issues?: unknown };
    const status = Number(err?.statusCode || (err?.issues ? 400 : 502));
    setResponseStatus(event, Number.isFinite(status) ? status : 502);
    return CustomResponse.error(err?.message || "Error al actualizar endpoint", "Error");
  }
});
