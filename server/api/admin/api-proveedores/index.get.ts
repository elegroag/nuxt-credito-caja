import type { H3Event } from "h3";
import { defineEventHandler, getQuery, setResponseStatus } from "h3";
import { z } from "zod";
import apiProveedoresService from "~~/server/services/admin/api-proveedores.service";
import { CustomResponse } from "~~/server/utils/customResponse";

const querySchema = z.object({
  busqueda: z.string().optional(),
  activo: z
    .enum(["true", "false"])
    .optional()
    .transform(v => (v === undefined ? undefined : v === "true"))
});

export default defineEventHandler(async (event: H3Event) => {
  try {
    const query = querySchema.parse(getQuery(event));
    const data = await apiProveedoresService().listProveedores({
      busqueda: query.busqueda,
      activo: query.activo
    });
    return CustomResponse.success(data, "Proveedores obtenidos.");
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string; issues?: unknown };
    const status = Number(err?.statusCode || (err?.issues ? 400 : 502));
    setResponseStatus(event, Number.isFinite(status) ? status : 502);
    return CustomResponse.error(
      err?.message || "Error al listar proveedores",
      "Error"
    );
  }
});
