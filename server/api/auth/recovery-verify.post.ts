import type { H3Event } from "h3";
import { defineEventHandler, readValidatedBody, setResponseStatus } from "h3";
import passwordRecoveryService from "~~/server/services/password-recovery.service";
import { CustomResponse } from "~~/server/utils/customResponse";
import { z } from "zod";

const bodySchema = z.object({
  coddoc: z.string().max(3),
  numero_documento: z.string().min(4).max(16),
  codigo: z.string().regex(/^\d{6}$/, "El código debe tener 6 dígitos")
});

export default defineEventHandler(async (event: H3Event) => {
  const recovery = passwordRecoveryService();

  try {
    const { coddoc, numero_documento, codigo } = await readValidatedBody(
      event,
      bodySchema.parse
    );

    const result = await recovery.verifyPin(coddoc, numero_documento, codigo);

    return CustomResponse.success(result, "Código validado correctamente.");
  } catch (e: unknown) {
    const err = e as { statusCode?: number; response?: { status?: number }; data?: { error?: string }; message?: string };
    const status = Number(err?.statusCode || err?.response?.status || 502);
    setResponseStatus(event, Number.isFinite(status) ? status : 502);

    return CustomResponse.error(
      err?.data?.error || err?.message || "Código inválido",
      "Error al validar el código."
    );
  }
});
