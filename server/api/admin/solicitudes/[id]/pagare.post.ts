import { z } from "zod";
import { pagareSolicitudService } from "~~/server/services/admin/pagare-solicitud.service";

const emitirSchema = z.object({
  formatoId: z.string().trim().min(1, "Debe seleccionar un formato de pagaré"),
  nombre: z.string().trim().max(255).optional()
});

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id")?.trim();
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: "ID de solicitud no proporcionado" });
  }

  const session = await getUserSession(event).catch(() => null);
  const user = session?.user as {
    username?: string;
    roles?: string[];
    permissions?: string[];
  } | undefined;

  if (!user?.username) {
    throw createError({ statusCode: 401, statusMessage: "No autenticado" });
  }

  const roles = user.roles || [];
  const perms = user.permissions || [];
  const permitido = roles.includes("administrator")
    || perms.includes("system.admin")
    || perms.includes("solicitudes.manage")
    || perms.includes("pagares.view");

  if (!permitido) {
    throw createError({
      statusCode: 403,
      statusMessage: "No tienes permiso para emitir pagarés"
    });
  }

  const rawBody = await readBody(event);
  const parsed = emitirSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: parsed.error.issues[0]?.message || "Datos inválidos"
    });
  }

  const result = await pagareSolicitudService.emitir({
    solicitudId: id,
    formatoId: parsed.data.formatoId,
    nombre: parsed.data.nombre,
    emitidoPor: user.username
  });

  return {
    success: true,
    data: result.pagare,
    idempotente: result.idempotente,
    message: result.idempotente
      ? "Se recuperó el pagaré ya emitido con esta referencia."
      : "Pagaré emitido en KIAI exitosamente."
  };
});
