import type { H3Event } from "h3";
import { createError, defineEventHandler, readValidatedBody, setResponseStatus } from "h3";
import AuthService from "~~/server/services/auth.service";
import {
  CAPTCHA_INVALIDO,
  verificarCaptcha
} from "~~/server/services/captcha.service";
import { z } from "zod";
import { CustomResponse } from "~~/server/utils/customResponse";

const captchaFields = {
  captchaId: z.string().uuid("Captcha inválido"),
  captcha: z.string().min(1, "Escriba el código de la imagen")
};

const bodySchema = z.union([
  z.object({
    username: z.string().min(3, "Username debe tener al menos 3 caracteres"),
    password: z.string().min(8, "Password debe tener al menos 8 caracteres"),
    ...captchaFields
  }),
  z.object({
    tipo_documento: z
      .string()
      .min(1, "El tipo de documento es requerido")
      .max(20),
    numero_documento: z
      .string()
      .min(4, "El número de documento debe tener al menos 4 caracteres")
      .max(16),
    password: z.string().min(8, "Password debe tener al menos 8 caracteres"),
    ...captchaFields
  })
]);

export default defineEventHandler(async (event: H3Event) => {
  const authService = AuthService();
  const body = await readValidatedBody(event, bodySchema.parse);

  try {
    // Validar captcha antes que credenciales para no filtrar existencia de usuario.
    if (!verificarCaptcha(body.captchaId, body.captcha)) {
      throw createError({
        statusCode: 400,
        message: CAPTCHA_INVALIDO
      });
    }

    const result = await authService.login(event, {
      password: body.password,
      ...("username" in body
        ? { username: body.username }
        : {
          tipo_documento: body.tipo_documento,
          numero_documento: body.numero_documento
        })
    });

    return CustomResponse.success(
      result,
      result.message || "Login completado."
    );
  } catch (e: unknown) {
    const err = e as {
      statusCode?: number
      response?: { status?: number }
      data?: { error?: string }
      message?: string
    };
    const status = Number(err?.statusCode || err?.response?.status || 502);
    setResponseStatus(event, Number.isFinite(status) ? status : 502);
    return CustomResponse.error(
      err?.data?.error || err?.message || "Error conectando con backend",
      "Error en el proceso de login."
    );
  }
});
