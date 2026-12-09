/**
 * documentos-pagares.service.spec.ts
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const updateMock = vi.fn();
vi.mock("~~/lib/prisma", () => ({
  default: {
    pagares_emitidos: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: (...args: unknown[]) => updateMock(...args)
    }
  }
}));

vi.mock("~~/server/utils/logger.service", () => ({
  loggerService: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  })
}));

import { documentosPagaresService } from "~~/server/services/firma/documentos-pagares.service";

const PDF = Buffer.from("%PDF-1.4\n%pagare de prueba");

describe("documentosPagaresService.descargar", () => {
  let dir: string;
  let cwd: string;

  beforeEach(() => {
    vi.clearAllMocks();
    updateMock.mockResolvedValue({});
    dir = mkdtempSync(join(tmpdir(), "pagares-"));
    cwd = process.cwd();
    process.chdir(dir);
  });

  afterEach(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });

  it("guarda el PDF y registra la ruta", async () => {
    const pagare = {
      id: 3n,
      solicitud_id: "000001-2026-01",
      kiai_pagare_id: "pag-abc",
      estado: "FIRMADO_EN_BLANCO",
      documento_pdf_ruta: null
    };

    const result = await documentosPagaresService.descargar(
      {
        descargarPdfPagare: async () => ({
          buffer: PDF,
          contentType: "application/pdf",
          filename: "pagare-pag-abc.pdf"
        })
      },
      pagare
    );

    expect(result.guardado).toBe(true);
    expect(result.ruta).toMatch(/^storage\/pagares\/000001-2026-01\/.+\.pdf$/);
    expect(readFileSync(join(dir, result.ruta!)).equals(PDF)).toBe(true);
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: 3n },
      data: expect.objectContaining({
        documento_pdf_ruta: result.ruta,
        documento_descargado_en: expect.any(Date)
      })
    });
  });

  it("no guarda si el contenido no es PDF", async () => {
    const result = await documentosPagaresService.descargar(
      {
        descargarPdfPagare: async () => ({
          buffer: Buffer.from("<html>error</html>"),
          contentType: "text/html",
          filename: "x.pdf"
        })
      },
      {
        id: 1n,
        solicitud_id: "000001-2026-01",
        kiai_pagare_id: "pag-1",
        estado: "FIRMADO_EN_BLANCO",
        documento_pdf_ruta: null
      }
    );

    expect(result).toEqual({ guardado: false, ruta: null });
    expect(updateMock).not.toHaveBeenCalled();
  });
});
