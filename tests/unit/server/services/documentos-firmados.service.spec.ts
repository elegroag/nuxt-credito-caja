/**
 * documentos-firmados.service.spec.ts
 *
 * Tests de la decodificación del Base64 que devuelve KIAI para el documento firmado y la auditoría.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const updateMock = vi.fn();
vi.mock("~~/lib/prisma", () => ({ default: { procesos_firma: { update: (...args: unknown[]) => updateMock(...args) } } }));
vi.mock("~~/server/utils/logger.service", () => ({
  loggerService: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() })
}));

// eslint-disable-next-line import/first
import { decodificarPdfBase64, documentosFirmadosService } from "~~/server/services/firma/documentos-firmados.service";

const PDF = Buffer.from("%PDF-1.4\n%contenido de prueba");
const PDF_B64 = PDF.toString("base64");

describe("decodificarPdfBase64", () => {
  it("devuelve el PDF decodificado", () => {
    expect(decodificarPdfBase64(PDF_B64)?.equals(PDF)).toBe(true);
  });

  it("acepta un prefijo data URI y saltos de línea", () => {
    const conPrefijo = `data:application/pdf;base64,${PDF_B64.slice(0, 10)}\n${PDF_B64.slice(10)}`;
    expect(decodificarPdfBase64(conPrefijo)?.equals(PDF)).toBe(true);
  });

  it("rechaza contenido que no es PDF", () => {
    expect(decodificarPdfBase64(Buffer.from("<html>error</html>").toString("base64"))).toBeNull();
  });

  it("rechaza valores vacíos o que no son texto", () => {
    expect(decodificarPdfBase64("")).toBeNull();
    expect(decodificarPdfBase64(undefined)).toBeNull();
    expect(decodificarPdfBase64(123)).toBeNull();
  });
});

describe("documentosFirmadosService.descargar", () => {
  let dir: string;
  const proceso = {
    id: 7n,
    solicitud_id: "000009-2026-01",
    proceso_id: "b3f9a1c2",
    documento_firmado_ruta: null,
    auditoria_ruta: null
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "firmados-"));
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    updateMock.mockReset().mockResolvedValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  });

  it("guarda ambos documentos con nombre UUID y marca la fecha de descarga", async () => {
    const api = {
      descargarDocumentoFirmado: vi.fn().mockResolvedValue({ base64String: PDF_B64 }),
      descargarAuditoria: vi.fn().mockResolvedValue({ base64String: PDF_B64 })
    };

    const resultado = await documentosFirmadosService.descargar(api, proceso);

    expect(resultado).toEqual({ firmado: true, auditoria: true });
    expect(api.descargarDocumentoFirmado).toHaveBeenCalledWith("b3f9a1c2");
    const data = updateMock.mock.calls[0]![0].data;
    expect(data.documento_firmado_ruta).toMatch(/^storage\/firmados\/000009-2026-01\/[0-9a-f-]{36}\.pdf$/);
    expect(data.auditoria_ruta).toMatch(/^storage\/firmados\/000009-2026-01\/[0-9a-f-]{36}\.pdf$/);
    expect(data.documentos_descargados_en).toBeInstanceOf(Date);
    expect(readFileSync(join(dir, data.documento_firmado_ruta)).equals(PDF)).toBe(true);
  });

  it("si la auditoría falla guarda solo el firmado y deja la auditoría para reintentar", async () => {
    const api = {
      descargarDocumentoFirmado: vi.fn().mockResolvedValue({ base64String: PDF_B64 }),
      descargarAuditoria: vi.fn().mockRejectedValue(new Error("HTTP 500"))
    };

    const resultado = await documentosFirmadosService.descargar(api, proceso);

    expect(resultado).toEqual({ firmado: true, auditoria: false });
    const data = updateMock.mock.calls[0]![0].data;
    expect(data.auditoria_ruta).toBeNull();
    expect(data.documentos_descargados_en).toBeNull();
  });

  it("no actualiza la base de datos si no se guardó ningún documento", async () => {
    const api = {
      descargarDocumentoFirmado: vi.fn().mockResolvedValue({ base64String: "no-es-pdf" }),
      descargarAuditoria: vi.fn().mockRejectedValue(new Error("HTTP 404"))
    };

    expect(await documentosFirmadosService.descargar(api, proceso)).toEqual({ firmado: false, auditoria: false });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("no vuelve a descargar lo que ya está guardado", async () => {
    const api = {
      descargarDocumentoFirmado: vi.fn(),
      descargarAuditoria: vi.fn().mockResolvedValue({ base64String: PDF_B64 })
    };

    await documentosFirmadosService.descargar(api, { ...proceso, documento_firmado_ruta: "storage/firmados/x/previo.pdf" });

    expect(api.descargarDocumentoFirmado).not.toHaveBeenCalled();
    expect(updateMock.mock.calls[0]![0].data.documento_firmado_ruta).toBe("storage/firmados/x/previo.pdf");
  });
});
