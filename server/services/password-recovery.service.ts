/**
 * password-recovery.service.ts
 *
 * Recuperación de contraseña con PIN de 6 dígitos enviado por correo.
 * El estado vive en la tabla `password_resets`; el PIN nunca se guarda en claro
 * (bcrypt) y el token de restablecimiento es de un solo uso.
 *
 * Flujo:
 *   1. requestPin(coddoc, numeroDocumento)     -> invalida previos, crea PIN, envía correo
 *   2. verifyPin(coddoc, numeroDocumento, pin) -> devuelve reset_token
 *   3. resetPassword(resetToken, password)     -> cambia el hash y marca usado_en
 */
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import prisma from "~~/lib/prisma";
import smtpMailerService from "~~/server/services/shared/smtp-mailer.service";

export const PIN_LENGTH = 6;
const PIN_TTL_MINUTES = 10;
const RESET_TOKEN_TTL_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 30_000;
const BCRYPT_ROUNDS = 10;

const generatePin = (): string =>
  crypto.randomInt(0, 10 ** PIN_LENGTH).toString().padStart(PIN_LENGTH, "0");

const generateResetToken = (): string => crypto.randomBytes(32).toString("hex");

const maskEmail = (email: string): string => {
  const [local = "", domain = ""] = email.split("@");
  if (!local || !domain) return email;
  const [domainName = "", ...rest] = domain.split(".");
  const tld = rest.length ? `.${rest.join(".")}` : "";
  return `${local.slice(0, 2)}***@${domainName.slice(0, 1)}***${tld}`;
};

const sendPinEmail = async (email: string, pin: string): Promise<void> => {
  const mailer = smtpMailerService();
  const subject = "Recuperación de contraseña - Comfaca Créditos";
  const html = `<html>
      <head><title>${subject}</title></head>
      <body>
          <h1>Recuperación de contraseña</h1>
          <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta en Comfaca Créditos.</p>
          <p><strong>Código:</strong> ${pin}</p>
          <p>El código vence en ${PIN_TTL_MINUTES} minutos y solo puede usarse una vez.</p>
          <p>Si no solicitaste este cambio, ignora este correo; tu contraseña actual seguirá siendo válida.</p>
          <hr>
          <p><small>Este correo fue enviado automáticamente desde el sistema de Comfaca Créditos.</small></p>
      </body>
      </html>`;

  await mailer.send({
    to: email,
    subject,
    html,
    text: `Tu código para restablecer la contraseña es: ${pin}. Vence en ${PIN_TTL_MINUTES} minutos.`
  });
};

const passwordRecoveryService = () => {
  /** Invalida las solicitudes vigentes del usuario (no usadas ni invalidadas). */
  const invalidatePending = async (userId: bigint) => {
    await prisma.password_resets.updateMany({
      where: {
        user_id: userId,
        invalidado_en: null,
        usado_en: null
      },
      data: {
        invalidado_en: new Date(),
        updated_at: new Date()
      }
    });
  };

  const findUserByDocumento = async (coddoc: string, numeroDocumento: string) =>
    prisma.users.findFirst({
      where: {
        tipo_documento: coddoc,
        numero_documento: numeroDocumento
      },
      select: {
        id: true,
        username: true,
        email: true,
        disabled: true,
        is_active: true
      }
    });

  /**
   * Paso 1: emite un PIN de 6 dígitos y lo envía al correo del usuario.
   * Lanza 404 si no existe la cuenta o si está deshabilitada.
   */
  const requestPin = async (
    coddoc: string,
    numeroDocumento: string,
    ip?: string
  ): Promise<{ email_masked: string; expires_in_minutes: number }> => {
    const user = await findUserByDocumento(coddoc, numeroDocumento);

    if (!user || user.disabled || !user.is_active) {
      throw createError({
        statusCode: 404,
        message: "No encontramos una cuenta activa con ese documento"
      });
    }

    const last = await prisma.password_resets.findFirst({
      where: { user_id: user.id },
      orderBy: { created_at: "desc" },
      select: { created_at: true }
    });

    if (last?.created_at && Date.now() - last.created_at.getTime() < RESEND_COOLDOWN_MS) {
      const remaining = Math.ceil(
        (RESEND_COOLDOWN_MS - (Date.now() - last.created_at.getTime())) / 1000
      );
      throw createError({
        statusCode: 429,
        message: `Debes esperar ${remaining} segundos antes de solicitar un nuevo código`
      });
    }

    await invalidatePending(user.id);

    const pin = generatePin();
    const now = new Date();

    await prisma.password_resets.create({
      data: {
        user_id: user.id,
        pin_hash: bcrypt.hashSync(pin, BCRYPT_ROUNDS),
        intentos_max: MAX_ATTEMPTS,
        expira_en: new Date(now.getTime() + PIN_TTL_MINUTES * 60_000),
        ip_solicitud: ip ?? null,
        created_at: now,
        updated_at: now
      }
    });

    // Si el envío falla, la solicitud queda creada pero el usuario no la recibe:
    // el error se propaga para que la UI informe que debe reintentar.
    await sendPinEmail(user.email, pin);

    return {
      email_masked: maskEmail(user.email),
      expires_in_minutes: PIN_TTL_MINUTES
    };
  };

  /**
   * Paso 2: valida el PIN y devuelve un token de restablecimiento de un solo uso.
   * Un PIN incorrecto consume un intento; al agotarlos la solicitud se invalida.
   */
  const verifyPin = async (
    coddoc: string,
    numeroDocumento: string,
    pin: string
  ): Promise<{ reset_token: string; expires_in_minutes: number }> => {
    const user = await findUserByDocumento(coddoc, numeroDocumento);

    if (!user) {
      throw createError({
        statusCode: 404,
        message: "No encontramos una cuenta activa con ese documento"
      });
    }

    const reset = await prisma.password_resets.findFirst({
      where: {
        user_id: user.id,
        invalidado_en: null,
        usado_en: null
      },
      orderBy: { created_at: "desc" }
    });

    if (!reset) {
      throw createError({
        statusCode: 400,
        message: "No hay una solicitud de recuperación vigente"
      });
    }

    if (reset.expira_en.getTime() <= Date.now()) {
      await prisma.password_resets.update({
        where: { id: reset.id },
        data: { invalidado_en: new Date(), updated_at: new Date() }
      });
      throw createError({
        statusCode: 400,
        message: "El código expiró; solicita uno nuevo"
      });
    }

    if (reset.verificado_en) {
      throw createError({
        statusCode: 400,
        message: "El código ya fue validado; continúa con el cambio de contraseña"
      });
    }

    const isValid = bcrypt.compareSync(pin, reset.pin_hash);

    if (!isValid) {
      const intentos = reset.intentos + 1;
      const agotado = intentos >= reset.intentos_max;

      await prisma.password_resets.update({
        where: { id: reset.id },
        data: {
          intentos,
          ...(agotado ? { invalidado_en: new Date() } : {}),
          updated_at: new Date()
        }
      });

      throw createError({
        statusCode: 401,
        message: agotado
          ? "Superaste el número de intentos; solicita un código nuevo"
          : "Código inválido"
      });
    }

    const now = new Date();
    const resetToken = generateResetToken();

    await prisma.password_resets.update({
      where: { id: reset.id },
      data: {
        reset_token: resetToken,
        verificado_en: now,
        expira_en: new Date(now.getTime() + RESET_TOKEN_TTL_MINUTES * 60_000),
        updated_at: now
      }
    });

    return {
      reset_token: resetToken,
      expires_in_minutes: RESET_TOKEN_TTL_MINUTES
    };
  };

  /**
   * Paso 3: cambia la contraseña usando el token emitido en verifyPin.
   * El token se invalida en la misma transacción que actualiza el hash.
   */
  const resetPassword = async (
    resetToken: string,
    newPassword: string
  ): Promise<{ username: string }> => {
    const reset = await prisma.password_resets.findUnique({
      where: { reset_token: resetToken },
      select: {
        id: true,
        user_id: true,
        expira_en: true,
        usado_en: true,
        invalidado_en: true,
        users: { select: { username: true } }
      }
    });

    if (!reset || reset.usado_en || reset.invalidado_en) {
      throw createError({
        statusCode: 400,
        message: "El enlace de restablecimiento no es válido o ya fue usado"
      });
    }

    if (reset.expira_en.getTime() <= Date.now()) {
      await prisma.password_resets.update({
        where: { id: reset.id },
        data: { invalidado_en: new Date(), updated_at: new Date() }
      });
      throw createError({
        statusCode: 400,
        message: "El enlace de restablecimiento expiró; solicita un código nuevo"
      });
    }

    const now = new Date();
    const passwordHash = bcrypt.hashSync(newPassword, BCRYPT_ROUNDS);

    await prisma.$transaction([
      prisma.users.update({
        where: { id: reset.user_id },
        data: {
          password_hash: passwordHash,
          remember_token: null,
          pin_verification: null,
          updated_at: now
        }
      }),
      prisma.password_resets.update({
        where: { id: reset.id },
        data: {
          usado_en: now,
          reset_token: null,
          updated_at: now
        }
      })
    ]);

    return { username: reset.users.username };
  };

  return {
    requestPin,
    verifyPin,
    resetPassword
  };
};

export default passwordRecoveryService;
