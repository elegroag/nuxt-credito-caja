import type { H3Event } from "h3";
import { defineEventHandler, getRouterParam, readValidatedBody, setResponseStatus } from "h3";
import codeudorService from "~~/server/services/codeudor.service";
import { CustomResponse } from "~~/server/utils/customResponse";

export default defineEventHandler(async (event: H3Event) => {
  try {
    const session = await getUserSession(event).catch(() => null);
    if (!session?.user?.id) {
      setResponseStatus(event, 401);
      return CustomResponse.error("No hay sesión activa", "Error de autenticación");
    }

    const id = Number(getRouterParam(event, "id"));
    if (!Number.isFinite(id)) {
      setResponseStatus(event, 400);
      return CustomResponse.error("ID inválido", "Solicitud inválida");
    }

    const service = codeudorService();
    const payload = await readValidatedBody(event, service.validateUpdate);
    const data = await service.actualizarDatos(
      id,
      {
        id: Number(session.user.id),
        roles: (session.user as { roles?: string[] }).roles || [],
        full_name: (session.user as { full_name?: string | null }).full_name,
        username: (session.user as { username?: string }).username
      },
      payload
    );

    const mensaje = data.otp_reenviado
      ? "Datos actualizados. Se envió un nuevo código al correo."
      : "Datos del codeudor actualizados.";

    return CustomResponse.success(data, mensaje);
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string; data?: { message?: string } };
    const businessMessage
      = err?.message
      || err?.data?.message
      || "Error al actualizar codeudor";
    const status = Number(err?.statusCode || 502);
    setResponseStatus(event, Number.isFinite(status) ? status : 502);
    return CustomResponse.error(
      businessMessage,
      "Error al actualizar datos del codeudor."
    );
  }
});
