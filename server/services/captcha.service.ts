import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import svgCaptcha from "svg-captcha";
import type { CaptchaDTO } from "~~/shared/types/captcha";

/** Sin caracteres ambiguos (0/O, 1/I/L). */
const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LINEAS_RUIDO = { low: 2, medium: 4, high: 6 } as const;
const MAX_PENDIENTES = 5000;

const CAPTCHA_LENGTH = Number(process.env.CAPTCHA_LENGTH || 5);
const CAPTCHA_TTL_MINUTES = Number(process.env.CAPTCHA_TTL_MINUTES || 5);
const CAPTCHA_NOISE_LEVEL = (process.env.CAPTCHA_NOISE_LEVEL || "medium") as
  | "low"
  | "medium"
  | "high";

type OpcionesCaptcha = NonNullable<Parameters<typeof svgCaptcha.create>[0]>;
const dibujar = svgCaptcha as unknown as (
  texto: string,
  opciones: OpcionesCaptcha
) => string;

const pendientes = new Map<string, { codigo: string, expira: number }>();

function depurar(ahora: number) {
  for (const [id, c] of pendientes) {
    if (c.expira <= ahora) pendientes.delete(id);
  }
  for (const id of pendientes.keys()) {
    if (pendientes.size < MAX_PENDIENTES) break;
    pendientes.delete(id);
  }
}

/** Header para forzar CAPTCHA_TEST_CODE en no-prod (E2E / capturas). */
export const CAPTCHA_TEST_HEADER = "x-captcha-test";

export interface GenerarCaptchaOpciones {
  /** Solo fuera de production y con CAPTCHA_TEST_CODE definido. */
  usarCodigoPrueba?: boolean
}

export function generarCaptcha(opciones: GenerarCaptchaOpciones = {}): CaptchaDTO {
  const ahora = Date.now();
  if (pendientes.size >= MAX_PENDIENTES) depurar(ahora);

  const length = Number.isFinite(CAPTCHA_LENGTH) && CAPTCHA_LENGTH > 0
    ? Math.min(CAPTCHA_LENGTH, 8)
    : 5;

  const codigoFijo
    = opciones.usarCodigoPrueba && process.env.NODE_ENV !== "production"
      ? (process.env.CAPTCHA_TEST_CODE || "ABC12").toUpperCase()
      : null;

  const codigo
    = codigoFijo
    ?? Array.from({ length }, () => CHARSET[randomInt(CHARSET.length)]!).join("");

  const id = randomUUID();
  const ttlMin = Number.isFinite(CAPTCHA_TTL_MINUTES) && CAPTCHA_TTL_MINUTES > 0
    ? CAPTCHA_TTL_MINUTES
    : 5;
  pendientes.set(id, { codigo, expira: ahora + ttlMin * 60_000 });

  const ruidoBase = LINEAS_RUIDO[CAPTCHA_NOISE_LEVEL] ?? LINEAS_RUIDO.medium;
  const svgBruto = dibujar(codigo, {
    width: 160,
    height: 56,
    fontSize: 46,
    noise: ruidoBase + randomInt(0, 3),
    color: false
  });
  const svg = svgBruto.replace("<svg", `<svg data-cid="${id}"`);
  return {
    id,
    imagen: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`
  };
}

/** Un solo uso: el captcha se descarta al verificarlo, sea correcto o no. */
export function verificarCaptcha(id: string, entrada: string): boolean {
  const captcha = pendientes.get(id);
  pendientes.delete(id);
  if (!captcha || captcha.expira <= Date.now()) return false;

  const esperado = Buffer.from(captcha.codigo);
  const recibido = Buffer.from(entrada.trim().toUpperCase());
  return esperado.length === recibido.length && timingSafeEqual(esperado, recibido);
}

export const CAPTCHA_INVALIDO
  = "El código de la imagen es incorrecto o ya venció";
