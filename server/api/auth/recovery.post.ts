import type { H3Event } from "h3";
import { defineEventHandler, readValidatedBody, setResponseStatus } from "h3";
import passwordRecoveryService from "~~/server/services/password-recovery.service";
import { CustomResponse } from "~~/server/utils/customResponse";
import { z } from "zod";

const bodySchema = z.object({
  coddoc: z.string().max(3),
  numero_documento: z.string().min(4).max(16)
});

export default defineEventHandler(async (event: H3Event) => {
  const recovery = passwordRecoveryService();

  try {
    const { coddoc, numero_documento } = await readValidatedBody(
      event,
      bodySchema.parse
    );

    const ip = getRequestIP(event, { xForwardedFor: true });
    const result = await recovery.requestPin(coddoc, numero_documento, ip);

    return CustomResponse.success(
      result,
      "Te enviamos un código de 6 dígitos a tu correo."
    );
  } catch (e: unknown) {
    const err = e as { statusCode?: number; response?: { status?: number }; data?: { error?: string }; message?: string };
    const status = Number(err?.statusCode || err?.response?.status || 502);
    setResponseStatus(event, Number.isFinite(status) ? status : 502);

    return CustomResponse.error(
      err?.data?.error || err?.message || "Error al solicitar el código",
      "Error en recovery."
    );
  }
});
