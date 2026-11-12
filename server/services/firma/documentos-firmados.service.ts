import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "fs/promises";
import { basename, dirname, resolve, sep } from "path";
import prisma from "~~/lib/prisma";
import { loggerService } from "~~/server/utils/logger.service";
import type { KiaiDocumentResponse } from "../api-kiai";
import { KIAI_PROVEEDOR } from "./kiai-firmado.mapper";

const Log = loggerService();

const FIRMADOS_DIR = "storage/firmados";

export type TipoDocumentoFirmado = "firmado" | "auditoria";

export interface DescargasKiai {
  descargarDocumentoFirmado: (id: string) => Promise<KiaiDocumentResponse>
  descargarAuditoria: (id: string) => Promise<KiaiDocumentResponse>
}

export interface ProcesoSinDocumentos {
  id: bigint
  solicitud_id: string
  proceso_id: string
  documento_firmado_ruta: string | null
  auditoria_ruta: string | null
}

/** Decodifica el Base64 de KIAI y devuelve el PDF, o null si el contenido no es un PDF */
export const decodificarPdfBase64 = (base64: unknown): Buffer | null => {
  if (typeof base64 !== "string" || !base64.trim()) return null;
  const limpio = base64.replace(/^data:[^,]*,/, "").replace(/\s/g, "");
  const pdf = Buffer.from(limpio, "base64");
  return pdf.subarray(0, 5).toString("latin1") === "%PDF-" ? pdf : null;
};

/** Resuelve la ruta y garantiza que quede dentro de storage/firmados */
const rutaAbsoluta = (rutaRelativa: string): string | null => {
  const base = resolve(process.cwd(), FIRMADOS_DIR);
  const ruta = resolve(process.cwd(), rutaRelativa);
  return ruta.startsWith(base + sep) ? ruta : null;
};

const parseId = (procesoId: string): bigint | null => (/^\d+$/.test(procesoId) ? BigInt(procesoId) : null);

class DocumentosFirmadosService {
  /** Procesos KIAI completados (no simulados) a los que aún les falta algún documento en storage */
  pendientes(limite = 20): Promise<ProcesoSinDocumentos[]> {
    return prisma.procesos_firma.findMany({
      where: {
        proveedor: KIAI_PROVEEDOR,
        estado: "COMPLETED",
        simulado: false,
        OR: [{ documento_firmado_ruta: null }, { auditoria_ruta: null }]
      },
      orderBy: { id: "asc" },
      take: limite,
      select: { id: true, solicitud_id: true, proceso_id: true, documento_firmado_ruta: true, auditoria_ruta: true }
    });
  }

  /**
   * Descarga de KIAI los documentos que falten y los guarda en storage/firmados/<solicitud>/<uuid>.pdf.
   * Un documento que falle queda sin ruta y se reintenta en el siguiente ciclo.
   */
  async descargar(api: DescargasKiai, proceso: ProcesoSinDocumentos): Promise<{ firmado: boolean, auditoria: boolean }> {
    const nuevos: string[] = [];
    let firmado = proceso.documento_firmado_ruta;
    let auditoria = proceso.auditoria_ruta;

    if (!firmado) {
      firmado = await this.guardar(() => api.descargarDocumentoFirmado(proceso.proceso_id), proceso, "firmado");
      if (firmado) nuevos.push(firmado);
    }
    if (!auditoria) {
      auditoria = await this.guardar(() => api.descargarAuditoria(proceso.proceso_id), proceso, "auditoria");
      if (auditoria) nuevos.push(auditoria);
    }

    if (nuevos.length > 0) {
      const now = new Date();
      try {
        await prisma.procesos_firma.update({
          where: { id: proceso.id },
          data: {
            documento_firmado_ruta: firmado,
            auditoria_ruta: auditoria,
            documentos_descargados_en: firmado && auditoria ? now : null,
            updated_at: now
          }
        });
      } catch (error) {
        await Promise.all(nuevos.map((r) => unlink(rutaAbsoluta(r) ?? "").catch(() => undefined)));
        throw error;
      }
    }

    return { firmado: Boolean(firmado), auditoria: Boolean(auditoria) };
  }

  /** Archivo guardado de un proceso de la solicitud, o null si no existe */
  async obtenerArchivo(solicitudId: string, procesoId: string, tipo: TipoDocumentoFirmado) {
    const id = parseId(procesoId);
    if (id === null) return null;

    const proceso = await prisma.procesos_firma.findFirst({
      where: { id, solicitud_id: solicitudId, proveedor: KIAI_PROVEEDOR },
      select: { documento_firmado_ruta: true, auditoria_ruta: true }
    });
    const rutaRelativa = tipo === "firmado" ? proceso?.documento_firmado_ruta : proceso?.auditoria_ruta;
    if (!rutaRelativa) return null;

    const ruta = rutaAbsoluta(rutaRelativa);
    return ruta ? { ruta, filename: basename(ruta) } : null;
  }

  private async guardar(
    descargar: () => Promise<KiaiDocumentResponse>,
    proceso: ProcesoSinDocumentos,
    tipo: TipoDocumentoFirmado
  ): Promise<string | null> {
    const contexto = { solicitudId: proceso.solicitud_id, procesoId: proceso.proceso_id, tipo };
    try {
      const pdf = decodificarPdfBase64((await descargar())?.base64String);
      if (!pdf) {
        Log.warn("DocumentosFirmados.guardar: KIAI no devolvió un PDF válido", contexto);
        return null;
      }

      const rutaRelativa = `${FIRMADOS_DIR}/${proceso.solicitud_id}/${randomUUID()}.pdf`;
      const destino = rutaAbsoluta(rutaRelativa);
      if (!destino) {
        Log.warn("DocumentosFirmados.guardar: Ruta inválida", contexto);
        return null;
      }

      await mkdir(dirname(destino), { recursive: true });
      await writeFile(destino, pdf);
      Log.info("DocumentosFirmados.guardar: Documento guardado", { ...contexto, ruta: rutaRelativa, bytes: pdf.length });
      return rutaRelativa;
    } catch (error: unknown) {
      Log.warn("DocumentosFirmados.guardar: Error al descargar", { ...contexto, error: (error as Error)?.message || "Unknown" });
      return null;
    }
  }
}

export const documentosFirmadosService = new DocumentosFirmadosService();
export default documentosFirmadosService;
