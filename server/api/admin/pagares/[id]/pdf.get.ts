import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { sendStream } from "h3";
import prisma from "~~/lib/prisma";
import apiKiaiPagares from "~~/server/services/api-kiai-pagares";
import { documentosPagaresService } from "~~/server/services/firma/documentos-pagares.service";
import { KIAI_PAGARE_ESTADOS_CON_PDF } from "~~/shared/types/kiai-pagares";

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: "ID de pagaré no proporcionado"
    });
  }

  try {
    // id de ruta = kiai_pagare_id (como ya usa el admin)
    const local = await prisma.pagares_emitidos.findUnique({
      where: { kiai_pagare_id: id.trim() },
      select: { id: true, estado: true, documento_pdf_ruta: true }
    });

    if (local?.documento_pdf_ruta) {
      const archivo = await documentosPagaresService.obtenerArchivo(local.id);
      if (archivo) {
        const info = await stat(archivo.ruta);
        setResponseHeaders(event, {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${archivo.filename}"`,
          "Content-Length": String(info.size)
        });
        return sendStream(event, createReadStream(archivo.ruta));
      }
    }

    if (local && !KIAI_PAGARE_ESTADOS_CON_PDF.includes(local.estado)) {
      throw createError({
        statusCode: 409,
        statusMessage: `El pagaré aún no tiene PDF disponible (estado ${local.estado})`
      });
    }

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
