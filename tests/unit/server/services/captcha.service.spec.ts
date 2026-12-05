import { describe, it, expect } from "vitest";
import {
  generarCaptcha,
  verificarCaptcha
} from "~~/server/services/captcha.service";

describe("captcha.service", () => {
  it("genera id e imagen data-uri", () => {
    const captcha = generarCaptcha();
    expect(captcha.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    expect(captcha.imagen.startsWith("data:image/svg+xml;base64,")).toBe(true);
  });

  it("verifica código de prueba en no-prod", () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "test";
    const captcha = generarCaptcha({ usarCodigoPrueba: true });
    expect(verificarCaptcha(captcha.id, "abc12")).toBe(true);
    // un solo uso
    expect(verificarCaptcha(captcha.id, "ABC12")).toBe(false);
    process.env.NODE_ENV = prev;
  });

  it("rechaza código incorrecto", () => {
    const captcha = generarCaptcha();
    expect(verificarCaptcha(captcha.id, "XXXXX")).toBe(false);
  });
});
