import type { H3Event } from "h3";
import { defineEventHandler, getHeader, setResponseStatus } from "h3";
import {
  CAPTCHA_TEST_HEADER,
  generarCaptcha
} from "~~/server/services/captcha.service";
import { CustomResponse } from "~~/server/utils/customResponse";

export default defineEventHandler((event: H3Event) => {
  try {
    const testHeader = getHeader(event, CAPTCHA_TEST_HEADER);
    const data = generarCaptcha({
      usarCodigoPrueba: Boolean(testHeader)
    });
    return CustomResponse.success(data, "Captcha generado.");
  } catch (e: unknown) {
    const err = e as { message?: string };
    setResponseStatus(event, 502);
    return CustomResponse.error(
      err?.message || "No se pudo generar el captcha",
      "Error"
    );
  }
});
