/**
 * sincronizar-pagare.service.spec.ts
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const updateMock = vi.fn();

vi.mock("~~/lib/prisma", () => ({
  default: {
    pagares_emitidos: { update: (...args: unknown[]) => updateMock(...args) }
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

import { sincronizarPagareEmitido } from "~~/server/services/firma/sincronizar-pagare.service";
import type { KiaiPagareDetalle } from "~~/shared/types/kiai-pagares";

const detalle = (estado: string): KiaiPagareDetalle =>
  ({
    id: "pag-1",
    numero: 10,
    referencia: "000001-2026-01",
    nombre: "Pagaré test",
    formatoId: "fmt-1",
    formatoNombre: "Formato",
    estado,
    creadoEn: "2026-03-01T00:00:00Z",
    firmadoEn: null,
    llenadoEn: null,
    firmantes: [],
    metodoFirma: "CLICK"
  }) as KiaiPagareDetalle;

describe("sincronizarPagareEmitido", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateMock.mockResolvedValue({});
  });

  it("actualiza estado y metadatos desde KIAI", async () => {
    const result = await sincronizarPagareEmitido(1n, detalle("FIRMADO_EN_BLANCO"), "EN_FIRMA");

    expect(result).toEqual({
      estadoAnterior: "EN_FIRMA",
      estado: "FIRMADO_EN_BLANCO",
      cambioEstado: true
    });
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: 1n },
      data: expect.objectContaining({
        estado: "FIRMADO_EN_BLANCO",
        numero: 10,
        metodo_firma: "CLICK",
        ultima_consulta: expect.any(Date)
      })
    });
  });

  it("marca cambioEstado false si el estado no cambió", async () => {
    const result = await sincronizarPagareEmitido(1n, detalle("EN_FIRMA"), "EN_FIRMA");
    expect(result.cambioEstado).toBe(false);
  });
});
