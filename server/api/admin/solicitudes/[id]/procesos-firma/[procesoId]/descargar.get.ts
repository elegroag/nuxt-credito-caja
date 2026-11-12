import type { H3Event } from "h3";
import { defineEventHandler, getQuery, getRouterParam, sendStream, setResponseHeaders, setResponseStatus } from "h3";
import { createReadStream, existsSync } from "fs";
import { documentosFirmadosService } from "~~/server/services/firma/documentos-firmados.service";
import type { TipoDocumentoFirmado } from "~~/server/services/firma/documentos-firmados.service";
import { CustomResponse } from "~~/server/utils/customResponse";
import { loggerService } from "~~/server/utils/logger.service";

const Log = loggerService();

const TIPOS: TipoDocumentoFirmado[] = ["firmado", "auditoria"];

export default defineEventHandler(async (event: H3Event) => {
  try {
    const id = getRouterParam(event, "id");
    const procesoId = getRouterParam(event, "procesoId");
    if (!id || !procesoId) {
      setResponseStatus(event, 400);
      return CustomResponse.error("ID de solicitud o de proceso no proporcionado", "Error de validación");
    }

    const tipo = String(getQuery(event).tipo || "firmado") as TipoDocumentoFirmado;
    if (!TIPOS.includes(tipo)) {
      setResponseStatus(event, 400);
      return CustomResponse.error("Tipo de documento inválido: use firmado o auditoria", "Error de validación");
    }

    const archivo = await documentosFirmadosService.obtenerArchivo(id, procesoId, tipo);
    if (!archivo || !existsSync(archivo.ruta)) {
      setResponseStatus(event, 404);
      return CustomResponse.error("El documento aún no está disponible", "Recurso no encontrado");
    }

    setResponseHeaders(event, {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${archivo.filename}"`
    });
    return sendStream(event, createReadStream(archivo.ruta));
  } catch (e: unknown) {
    const err = e as { message?: string };
    Log.error("procesos-firma.descargar: Error catch", { error: err?.message || "Unknown" });
    setResponseStatus(event, 500);
    return CustomResponse.error(err?.message || "Error al descargar documento", "Error al descargar documento.");
  }
});
