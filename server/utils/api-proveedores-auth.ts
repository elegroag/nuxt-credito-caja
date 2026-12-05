import type { H3Event } from "h3";
import { createError } from "h3";
import rbacService from "~~/server/services/rbac.service";

/** Exige sesión + permiso de gestión de API proveedores (o admin). */
export async function requireApiProveedoresManage(event: H3Event) {
  const session = await requireUserSession(event);
  const roles = session.user.roles || [];
  const permissions = await rbacService().getPermissionsForRoles(roles);

  const allowed
    = roles.includes("administrator")
      || permissions.includes("system.admin")
      || permissions.includes("api_proveedores.manage");

  if (!allowed) {
    throw createError({
      statusCode: 403,
      message: "Sin permiso para gestionar API proveedores"
    });
  }

  return { session, roles, permissions };
}
