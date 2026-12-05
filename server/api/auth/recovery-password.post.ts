import type { H3Event } from "h3";
import { defineEventHandler, readValidatedBody, setResponseStatus } from "h3";
import passwordRecoveryService from "~~/server/services/password-recovery.service";
import { CustomResponse } from "~~/server/utils/customResponse";
import { z } from "zod";

const bodySchema = z
  .object({
    reset_token: z.string().min(32),
    password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
    confirmar_password: z.string().min(8)
  })
  .refine(data => data.password === data.confirmar_password, {
    message: "Las contraseñas no coinciden",
    path: ["confirmar_password"]
  });

export default defineEventHandler(async (event: H3Event) => {
  const recovery = passwordRecoveryService();

  try {
    const { reset_token, password } = await readValidatedBody(
      event,
      bodySchema.parse
    );

    const result = await recovery.resetPassword(reset_token, password);

    return CustomResponse.success(
      result,
      "Contraseña actualizada. Ya puedes iniciar sesión."
    );
  } catch (e: unknown) {
    const err = e as { statusCode?: number; response?: { status?: number }; data?: { error?: string }; message?: string };
    const status = Number(err?.statusCode || err?.response?.status || 502);
    setResponseStatus(event, Number.isFinite(status) ? status : 502);

    return CustomResponse.error(
      err?.data?.error || err?.message || "Error al restablecer la contraseña",
      "Error al restablecer la contraseña."
    );
  }
});
