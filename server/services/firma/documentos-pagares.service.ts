import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "fs/promises";
import { basename, dirname, resolve, sep } from "path";
import prisma from "~~/lib/prisma";
import { loggerService } from "~~/server/utils/logger.service";
import { KIAI_PAGARE_ESTADOS_CON_PDF } from "~~/shared/types/kiai-pagares";

const Log = loggerService();

const PAGARES_DIR = "storage/pagares";

export interface DescargasPagareKiai {
  descargarPdfPagare: (id: string) => Promise<{ buffer: Buffer, contentType: string, filename: string }>
}

export interface PagareSinDocumento {
  id: bigint
  solicitud_id: string
  kiai_pagare_id: string
  estado: string
  documento_pdf_ruta: string | null
}

/** Resuelve la ruta y garantiza que quede dentro de storage/pagares */
const rutaAbsoluta = (rutaRelativa: string): string | null => {
  const base = resolve(process.cwd(), PAGARES_DIR);
  const ruta = resolve(process.cwd(), rutaRelativa);
  return ruta.startsWith(base + sep) ? ruta : null;
};

const esPdf = (buffer: Buffer): boolean =>
  buffer.length >= 5 && buffer.subarray(0, 5).toString("latin1") === "%PDF-";

class DocumentosPagaresService {
  /** Pagarés con PDF disponible en KIAI y sin archivo local */
  pendientes(limite = 20): Promise<PagareSinDocumento[]> {
    return prisma.pagares_emitidos.findMany({
      where: {
        estado: { in: [...KIAI_PAGARE_ESTADOS_CON_PDF] },
        documento_pdf_ruta: null
      },
      orderBy: { id: "asc" },
      take: limite,
      select: {
        id: true,
        solicitud_id: true,
        kiai_pagare_id: true,
        estado: true,
        documento_pdf_ruta: true
      }
    });
  }

  /**
   * Descarga el PDF desde KIAI y lo guarda en storage/pagares/<solicitud>/<uuid>.pdf.
   * Si falla, la ruta queda null y se reintenta en el siguiente ciclo.
   */
  async descargar(
    api: DescargasPagareKiai,
    pagare: PagareSinDocumento
  ): Promise<{ guardado: boolean, ruta: string | null }> {
    if (pagare.documento_pdf_ruta) {
      return { guardado: true, ruta: pagare.documento_pdf_ruta };
    }

    const contexto = {
      solicitudId: pagare.solicitud_id,
      kiaiPagareId: pagare.kiai_pagare_id,
      estado: pagare.estado
    };

    let rutaRelativa: string | null = null;
    try {
      const { buffer } = await api.descargarPdfPagare(pagare.kiai_pagare_id);
      if (!esPdf(buffer)) {
        await Log.warn("DocumentosPagares.descargar: KIAI no devolvió un PDF válido", contexto);
        return { guardado: false, ruta: null };
      }

      rutaRelativa = `${PAGARES_DIR}/${pagare.solicitud_id}/${randomUUID()}.pdf`;
      const destino = rutaAbsoluta(rutaRelativa);
      if (!destino) {
        await Log.warn("DocumentosPagares.descargar: Ruta inválida", contexto);
        return { guardado: false, ruta: null };
      }

      await mkdir(dirname(destino), { recursive: true });
      await writeFile(destino, buffer);

      const now = new Date();
      try {
        await prisma.pagares_emitidos.update({
          where: { id: pagare.id },
          data: {
            documento_pdf_ruta: rutaRelativa,
            documento_descargado_en: now,
            updated_at: now
          }
        });
      } catch (error) {
        await unlink(destino).catch(() => undefined);
        throw error;
      }

      await Log.info("DocumentosPagares.descargar: PDF guardado", {
        ...contexto,
        ruta: rutaRelativa,
        bytes: buffer.length
      });
      return { guardado: true, ruta: rutaRelativa };
    } catch (error: unknown) {
      await Log.warn("DocumentosPagares.descargar: Error al descargar", {
        ...contexto,
        error: (error as Error)?.message || "Unknown"
      });
      return { guardado: false, ruta: null };
    }
  }

  /** Archivo local del pagaré, o null si no existe en storage */
  async obtenerArchivo(pagareDbId: bigint) {
    const pagare = await prisma.pagares_emitidos.findUnique({
      where: { id: pagareDbId },
      select: { documento_pdf_ruta: true, kiai_pagare_id: true }
    });
    if (!pagare?.documento_pdf_ruta) return null;

    const ruta = rutaAbsoluta(pagare.documento_pdf_ruta);
    return ruta
      ? { ruta, filename: basename(ruta), kiai_pagare_id: pagare.kiai_pagare_id }
      : null;
  }
}

export const documentosPagaresService = new DocumentosPagaresService();
export default documentosPagaresService;
