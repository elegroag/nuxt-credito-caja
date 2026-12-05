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
import {
  API_PROVEEDOR_AMBIENTE,
  API_PROVEEDOR_TIPO_AUTH
} from "~~/shared/types/api-proveedores";

const bodySchema = z.object({
  codigo: z.string().min(1).max(40).optional(),
  nombre: z.string().min(1).max(120).optional(),
  host: z.string().min(1).max(255).optional(),
  tipo_auth: z.enum(API_PROVEEDOR_TIPO_AUTH).optional(),
  usuario: z.string().max(120).nullable().optional(),
  password: z.string().max(255).nullable().optional(),
  endpoint_token: z.string().max(255).nullable().optional(),
  ambiente: z.enum(API_PROVEEDOR_AMBIENTE).optional(),
  activo: z.boolean().optional()
});

export default defineEventHandler(async (event: H3Event) => {
  try {
    await requireApiProveedoresManage(event);
    const id = Number(getRouterParam(event, "id"));
    if (!Number.isFinite(id) || id <= 0) {
      setResponseStatus(event, 400);
      return CustomResponse.error("ID inválido", "Error de validación");
    }

    const body = await readValidatedBody(event, bodySchema.parse);
    const data = await apiProveedoresService().updateProveedor(id, body);
    return CustomResponse.success(data, "Proveedor actualizado.");
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string; issues?: unknown };
    const status = Number(err?.statusCode || (err?.issues ? 400 : 502));
    setResponseStatus(event, Number.isFinite(status) ? status : 502);
    return CustomResponse.error(err?.message || "Error al actualizar proveedor", "Error");
  }
});
