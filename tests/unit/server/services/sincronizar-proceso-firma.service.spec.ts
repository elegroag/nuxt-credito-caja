/**
 * sincronizar-proceso-firma.service.spec.ts
 *
 * Cierra PENDIENTE_FIRMADO solo en estados finales KIAI; actualiza procesos_firma siempre.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const updateProceso = vi.fn();
const updateManySolicitud = vi.fn();
const createTimeline = vi.fn();

vi.mock("~~/lib/prisma", () => ({
  default: {
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        procesos_firma: { update: (...args: unknown[]) => updateProceso(...args) },
        solicitudes_credito: { updateMany: (...args: unknown[]) => updateManySolicitud(...args) },
        solicitud_timeline: { create: (...args: unknown[]) => createTimeline(...args) }
      })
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

import { sincronizarProcesoFirma } from "~~/server/services/firma/sincronizar-proceso-firma.service";
import type { KiaiProcessDetail } from "~~/server/services/api-kiai";

const detalle = (status: string): KiaiProcessDetail =>
  ({
    id: "proc-1",
    status,
    completedAt: status === "COMPLETED" ? "2026-03-01T12:00:00Z" : null,
    expiresAt: null,
    signers: []
  }) as unknown as KiaiProcessDetail;

describe("sincronizarProcesoFirma", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateManySolicitud.mockResolvedValue({ count: 1 });
    updateProceso.mockResolvedValue({});
    createTimeline.mockResolvedValue({});
  });

  it("en IN_PROGRESS solo actualiza procesos_firma", async () => {
    const result = await sincronizarProcesoFirma(1n, "000001-2026-01", detalle("IN_PROGRESS"));

    expect(result).toEqual({ estadoProceso: "IN_PROGRESS", estadoSolicitud: null });
    expect(updateProceso).toHaveBeenCalledOnce();
    expect(updateManySolicitud).not.toHaveBeenCalled();
    expect(createTimeline).not.toHaveBeenCalled();
  });

  it("en COMPLETED cierra la solicitud a FIRMADO y crea timeline", async () => {
    const result = await sincronizarProcesoFirma(1n, "000001-2026-01", detalle("COMPLETED"));

    expect(result).toEqual({ estadoProceso: "COMPLETED", estadoSolicitud: "FIRMADO" });
    expect(updateManySolicitud).toHaveBeenCalledWith({
      where: { numero_solicitud: "000001-2026-01", estado: "PENDIENTE_FIRMADO" },
      data: expect.objectContaining({ estado: "FIRMADO" })
    });
    expect(createTimeline).toHaveBeenCalledOnce();
  });

  it("si la solicitud ya no está PENDIENTE_FIRMADO no crea timeline", async () => {
    updateManySolicitud.mockResolvedValue({ count: 0 });

    const result = await sincronizarProcesoFirma(1n, "000001-2026-01", detalle("COMPLETED"));

    expect(result).toEqual({ estadoProceso: "COMPLETED", estadoSolicitud: null });
    expect(createTimeline).not.toHaveBeenCalled();
  });
});
