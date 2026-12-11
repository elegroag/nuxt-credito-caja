import { describe, it, expect } from "vitest";
import {
  estadoDestinoAprobacionAdmin,
  esSeleccionAprobacionAdmin,
  puedeTransicionarEstadoAdmin
} from "~~/shared/utils/solicitud-estado-transiciones";

describe("estadoDestinoAprobacionAdmin", () => {
  it("desde FIRMADO envía a evaluación final", () => {
    expect(estadoDestinoAprobacionAdmin("FIRMADO")).toBe(
      "EVALUACION_FINAL"
    );
  });

  it("desde ENVIADO_VALIDACION envía a APROBADA", () => {
    expect(estadoDestinoAprobacionAdmin("ENVIADO_VALIDACION")).toBe("APROBADA");
  });

  it("desde evaluación final, aprobar apunta a DESEMBOLSADO", () => {
    expect(estadoDestinoAprobacionAdmin("EVALUACION_FINAL")).toBe(
      "DESEMBOLSADO"
    );
  });
});

describe("esSeleccionAprobacionAdmin", () => {
  it("marca EVALUACION_FINAL como aprobación si está FIRMADO", () => {
    expect(
      esSeleccionAprobacionAdmin("FIRMADO", "EVALUACION_FINAL")
    ).toBe(true);
    expect(esSeleccionAprobacionAdmin("FIRMADO", "APROBADA")).toBe(false);
  });

  it("marca DESEMBOLSADO como aprobación en evaluación final", () => {
    expect(
      esSeleccionAprobacionAdmin("EVALUACION_FINAL", "DESEMBOLSADO")
    ).toBe(true);
    expect(esSeleccionAprobacionAdmin("EVALUACION_FINAL", "APROBADA")).toBe(
      false
    );
  });

  it("marca APROBADA como aprobación en flujo pre-firma", () => {
    expect(esSeleccionAprobacionAdmin("ENVIADO_VALIDACION", "APROBADA")).toBe(
      true
    );
  });
});

describe("puedeTransicionarEstadoAdmin", () => {
  it("permite FIRMADO → EVALUACION_FINAL", () => {
    expect(
      puedeTransicionarEstadoAdmin("FIRMADO", "EVALUACION_FINAL")
    ).toEqual({ ok: true });
  });

  it("bloquea FIRMADO → APROBADA", () => {
    const result = puedeTransicionarEstadoAdmin("FIRMADO", "APROBADA");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(/evaluación final/i);
    }
  });

  it("permite ENVIADO_VALIDACION → APROBADA", () => {
    expect(
      puedeTransicionarEstadoAdmin("ENVIADO_VALIDACION", "APROBADA")
    ).toEqual({ ok: true });
  });

  it("permite EVALUACION_FINAL → DESEMBOLSADO", () => {
    expect(
      puedeTransicionarEstadoAdmin("EVALUACION_FINAL", "DESEMBOLSADO")
    ).toEqual({ ok: true });
  });

  it("bloquea EVALUACION_FINAL → APROBADA", () => {
    const result = puedeTransicionarEstadoAdmin(
      "EVALUACION_FINAL",
      "APROBADA"
    );
    expect(result.ok).toBe(false);
  });

  it("permite cierres desde estado activo", () => {
    expect(puedeTransicionarEstadoAdmin("FIRMADO", "RECHAZADA")).toEqual({
      ok: true
    });
    expect(puedeTransicionarEstadoAdmin("APROBADA", "DESESTIMADA")).toEqual({
      ok: true
    });
  });

  it("bloquea salir de un estado de cierre", () => {
    const result = puedeTransicionarEstadoAdmin("RECHAZADA", "APROBADA");
    expect(result.ok).toBe(false);
  });

  it("bloquea salir de DESEMBOLSADO", () => {
    const result = puedeTransicionarEstadoAdmin("DESEMBOLSADO", "RECHAZADA");
    expect(result.ok).toBe(false);
  });

  it("bloquea transición al mismo estado", () => {
    const result = puedeTransicionarEstadoAdmin("APROBADA", "APROBADA");
    expect(result.ok).toBe(false);
  });
});
