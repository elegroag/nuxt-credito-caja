import prisma from "../lib/prisma.ts";
import { estadosSolicitud } from "./seeders/estados-solicitud.seed";
import { users } from "./seeders/users.seed";
import { empresasConvenio } from "./seeders/empresas-convenio.seed";
import { modulesSeed, routePermissionsSeed } from "./seeders/modules.seed";
import { notifications } from "./seeders/notifications.seed";
import { numeroSolicitudes } from "./seeders/numero-solicitudes.seed";
import { pdfsGenerados } from "./seeders/pdfs-generados.seed";
import { personalAccessTokens } from "./seeders/personal-access-tokens.seed";
import { roles } from "./seeders/roles.seed";
import { permissions, rolePermissionMap } from "./seeders/permissions.seed";
import { sessions } from "./seeders/sessions.seed";
import { solicitudDocumentos } from "./seeders/solicitud-documentos.seed";
import { solicitudPayload } from "./seeders/solicitud-payload.seed";
import { solicitudSolicitante } from "./seeders/solicitud-solicitante.seed";
import { solicitudTimeline } from "./seeders/solicitud-timeline.seed";
import { solicitudesCredito } from "./seeders/solicitudes-credito.seed";
import { tipoDocumentos } from "./seeders/tipo-documentos.seed";
import { firmantesSolicitud } from "./seeders/firmantes-solicitud.seed";
import { configurations } from "./seeders/configurations.seed";
import { seedCmsContenido } from "./seeders/cms-contenido.seed";
import bcrypt from "bcryptjs";

async function main() {
  console.log("Seeding database...");

  await seedEstadosSolicitud();
  await seedRoles();
  await seedPermissions();
  await seedRolePermissions();
  await seedModules();
  await seedModulePermissions();
  await seedRoutePermissions();
  await seedTipoDocumentos();
  await seedEmpresasConvenio();
  // Limpiar primero; luego recrear users (FK owner_username de solicitudes)
  await resetUsersAndSolicitudes();
  await seedUsers();
  await seedSessions();
  await seedPersonalAccessTokens();
  await seedNumeroSolicitudes();
  await seedSolicitudesCredito();
  await seedSolicitudSolicitante();
  await seedSolicitudPayload();
  await seedSolicitudTimeline();
  await seedSolicitudDocumentos();
  await seedFirmantesSolicitud();
  await seedConfigurations();
  const cmsCount = await seedCmsContenido(prisma);
  console.log(`✅ CMS dinámico (${cmsCount} campos) seeded`);
}

async function _resetSolicitudesTables() {
  console.log("Limpiando tablas de solicitudes...");
  await prisma.solicitud_documentos.deleteMany({});
  await prisma.firmantes_solicitud.deleteMany({});
  await prisma.solicitud_timeline.deleteMany({});
  await prisma.solicitud_payload.deleteMany({});
  await prisma.solicitud_solicitante.deleteMany({});
  await prisma.solicitudes_credito.deleteMany({});
  await prisma.numero_solicitudes.deleteMany({});
  console.log("✅ Tablas de solicitudes limpiadas");
}

async function seedConfigurations() {
  console.log("Seeding configurations...");

  await prisma.configurations.deleteMany({});

  const countConfig = await prisma.configurations.count();
  if (countConfig == 0) {
    const configData = configurations.map((config) => {
      return {
        ...config,
        created_at: new Date(config.created_at).toISOString(),
        updated_at: new Date(config.updated_at).toISOString()
      };
    });
    await prisma.configurations.createMany({
      data: configData as unknown[]
    });
    console.log("✅ Configurations seeded");
  } else {
    console.log("⏭️  Configurations already seeded");
  }
}

async function seedEstadosSolicitud() {
  console.log("Seeding estados_solicitud...");

  const countEstados = await prisma.estados_solicitud.count();
  if (countEstados == 0) {
    await prisma.estados_solicitud.createMany({
      data: estadosSolicitud as unknown[]
    });
    console.log("✅ Estados de solicitud seeded");
  } else {
    console.log("⏭️  Estados de solicitud already seeded");
  }
}

async function seedUsers() {
  console.log("Seeding users...");

  const countUser = await prisma.users.count();
  if (countUser == 0) {
    const userData = users.map((user) => {
      const { password_hardcoded, ...userWithoutPassword } = user;
      return {
        ...userWithoutPassword,
        password_hash: bcrypt.hashSync(password_hardcoded, 10),
        email_verified_at: user.email_verified_at
          ? new Date(user.email_verified_at).toISOString()
          : null,
        created_at: new Date(user.created_at).toISOString(),
        updated_at: new Date(user.updated_at).toISOString()
      };
    });

    await prisma.users.createMany({
      data: userData as unknown[]
    });
    console.log("✅ Users seeded");
  } else {
    console.log("⏭️  Users already seeded");
  }
}

async function resetUsersAndSolicitudes() {
  console.log("Limpiando users y solicitudes...");
  await prisma.solicitud_documentos.deleteMany({});
  await prisma.firmantes_solicitud.deleteMany({});
  await prisma.solicitud_timeline.deleteMany({});
  await prisma.solicitud_payload.deleteMany({});
  await prisma.solicitud_solicitante.deleteMany({});
  await prisma.pagares_emitidos.deleteMany({});
  await prisma.pdfs_generados.deleteMany({});
  await prisma.procesos_firma.deleteMany({});
  await prisma.firmar_anexos.deleteMany({});
  await prisma.solicitudes_credito.deleteMany({});
  await prisma.numero_solicitudes.deleteMany({});
  await prisma.notifications.deleteMany({});
  await prisma.sessions.deleteMany({});
  await prisma.personal_access_tokens.deleteMany({});
  await prisma.users.deleteMany({});
  console.log("✅ Users y solicitudes limpiados");
}

async function seedRoles() {
  console.log("Seeding roles...");

  // Migración legacy solo si aún no existe el nombre canónico
  const legacyCodeudor = await prisma.roles.findUnique({
    where: { nombre: "codeudor" }
  });
  const modernCodeudor = await prisma.roles.findUnique({
    where: { nombre: "user_codeudor" }
  });

  if (legacyCodeudor && !modernCodeudor) {
    await prisma.roles.update({
      where: { nombre: "codeudor" },
      data: {
        nombre: "user_codeudor",
        etiqueta: "Codeudor",
        descripcion:
          "Codeudor externo que consulta responsabilidades contractuales y firma como garante",
        tipo: "sistema",
        updated_at: new Date().toISOString()
      }
    });
  } else if (legacyCodeudor && modernCodeudor) {
    console.log("⏭️  Rol legacy 'codeudor' omitido: 'user_codeudor' ya está registrado");
  }

  for (const role of roles) {
    await prisma.roles.upsert({
      where: { nombre: role.nombre },
      create: {
        nombre: role.nombre,
        etiqueta: role.etiqueta,
        descripcion: role.descripcion,
        tipo: role.tipo,
        permisos: role.permisos,
        color: role.color,
        orden: role.orden,
        activo: role.activo,
        created_at: new Date(role.created_at).toISOString(),
        updated_at: new Date(role.updated_at).toISOString()
      },
      update: {
        etiqueta: role.etiqueta,
        descripcion: role.descripcion,
        tipo: role.tipo,
        color: role.color,
        orden: role.orden,
        activo: role.activo,
        updated_at: new Date().toISOString()
      }
    });
  }
  console.log("✅ Roles seeded (upsert)");
}

async function seedPermissions() {
  console.log("Seeding permissions...");
  const now = new Date().toISOString();
  for (const perm of permissions) {
    await prisma.permissions.upsert({
      where: { key: perm.key },
      create: {
        key: perm.key,
        etiqueta: perm.etiqueta,
        descripcion: perm.descripcion,
        activo: true,
        created_at: now,
        updated_at: now
      },
      update: {
        etiqueta: perm.etiqueta,
        descripcion: perm.descripcion,
        activo: true,
        updated_at: now
      }
    });
  }
  console.log("✅ Permissions seeded");
}

async function seedRolePermissions() {
  console.log("Seeding role_permissions...");
  const allPerms = await prisma.permissions.findMany({ select: { id: true, key: true } });
  const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));
  const allRoles = await prisma.roles.findMany({
    where: { tipo: "sistema" },
    select: { id: true, nombre: true }
  });

  await prisma.role_permissions.deleteMany({});

  const rows: Array<{ role_id: bigint; permission_id: bigint }> = [];
  for (const role of allRoles) {
    const keys = rolePermissionMap[role.nombre] || [];
    for (const key of keys) {
      const permissionId = permByKey.get(key);
      if (!permissionId) continue;
      rows.push({ role_id: role.id, permission_id: permissionId });
    }
  }
  if (rows.length > 0) {
    await prisma.role_permissions.createMany({ data: rows, skipDuplicates: true });
  }
  console.log(`✅ Role permissions seeded (${rows.length})`);
}

async function seedModules() {
  console.log("Seeding modules...");
  const now = new Date().toISOString();
  const keepKeys = modulesSeed.map((m) => m.key);

  // Desactivar módulos legacy que no estén en el seed canónico
  await prisma.modules.updateMany({
    where: { key: { notIn: keepKeys } },
    data: { active: "N", updated_at: now }
  });

  for (const mod of modulesSeed) {
    await prisma.modules.upsert({
      where: { key: mod.key },
      create: {
        key: mod.key,
        title: mod.title,
        href: mod.href,
        icon: mod.icon,
        abbr: mod.abbr || null,
        section: mod.section,
        ordering: mod.ordering,
        active: "S",
        description: mod.description || null,
        required_roles: mod.requiredRoles || null,
        excluded_roles: mod.excludedRoles || null,
        permissions_required: mod.permissionKeys || null,
        created_at: now,
        updated_at: now
      },
      update: {
        title: mod.title,
        href: mod.href,
        icon: mod.icon,
        abbr: mod.abbr || null,
        section: mod.section,
        ordering: mod.ordering,
        active: "S",
        description: mod.description || null,
        required_roles: mod.requiredRoles || null,
        excluded_roles: mod.excludedRoles || null,
        permissions_required: mod.permissionKeys || null,
        updated_at: now
      }
    });
  }
  console.log("✅ Modules seeded (upsert)");
}

async function seedModulePermissions() {
  console.log("Seeding module_permissions...");
  const allPerms = await prisma.permissions.findMany({ select: { id: true, key: true } });
  const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));
  const mods = await prisma.modules.findMany({
    where: { key: { in: modulesSeed.map((m) => m.key) } },
    select: { id: true, key: true }
  });
  const modByKey = new Map(mods.map((m) => [m.key, m.id]));

  await prisma.module_permissions.deleteMany({
    where: { module_id: { in: mods.map((m) => m.id) } }
  });

  const rows: Array<{ module_id: bigint; permission_id: bigint }> = [];
  for (const mod of modulesSeed) {
    const moduleId = modByKey.get(mod.key);
    if (!moduleId || !mod.permissionKeys?.length) continue;
    for (const key of mod.permissionKeys) {
      const permissionId = permByKey.get(key);
      if (!permissionId) continue;
      rows.push({ module_id: moduleId, permission_id: permissionId });
    }
  }
  if (rows.length > 0) {
    await prisma.module_permissions.createMany({ data: rows, skipDuplicates: true });
  }
  console.log(`✅ Module permissions seeded (${rows.length})`);
}

async function seedRoutePermissions() {
  console.log("Seeding route_permissions...");
  const allPerms = await prisma.permissions.findMany({ select: { id: true, key: true } });
  const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));
  const now = new Date().toISOString();

  await prisma.route_permissions.deleteMany({});

  const rows = routePermissionsSeed
    .map((r) => {
      const permissionId = permByKey.get(r.permissionKey);
      if (!permissionId) return null;
      return {
        path_prefix: r.path_prefix,
        permission_id: permissionId,
        activo: true,
        ordering: r.ordering,
        created_at: now,
        updated_at: now
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  if (rows.length > 0) {
    await prisma.route_permissions.createMany({ data: rows });
  }
  console.log(`✅ Route permissions seeded (${rows.length})`);
}

async function seedTipoDocumentos() {
  console.log("Seeding tipo_documentos...");

  const countTipoDocumentos = await prisma.tipo_documentos.count();
  if (countTipoDocumentos == 0) {
    const tipoDocumentosData = tipoDocumentos.map((tipo) => {
      return {
        ...tipo,
        created_at: new Date(tipo.created_at).toISOString(),
        updated_at: new Date(tipo.updated_at).toISOString()
      };
    });
    await prisma.tipo_documentos.createMany({
      data: tipoDocumentosData as unknown[]
    });
    console.log("✅ Tipo documentos seeded");
  } else {
    console.log("⏭️  Tipo documentos already seeded");
  }
}

async function seedEmpresasConvenio() {
  console.log("Seeding empresas_convenio...");

  const countEmpresas = await prisma.empresas_convenio.count();
  if (countEmpresas == 0) {
    const empresasData = empresasConvenio.map((empresa) => {
      return {
        ...empresa,
        created_at: new Date(empresa.created_at).toISOString(),
        updated_at: new Date(empresa.updated_at).toISOString(),
        fecha_convenio: new Date(empresa.fecha_convenio).toISOString(),
        fecha_vencimiento: new Date(empresa.fecha_vencimiento).toISOString()
      };
    });
    await prisma.empresas_convenio.createMany({
      data: empresasData as unknown[]
    });
    console.log("✅ Empresas convenio seeded");
  } else {
    console.log("⏭️  Empresas convenio already seeded");
  }
}

async function seedSessions() {
  console.log("Seeding sessions...");

  const countSessions = await prisma.sessions.count();
  if (countSessions == 0) {
    await prisma.sessions.createMany({
      data: sessions as unknown[]
    });
    console.log("✅ Sessions seeded");
  } else {
    console.log("⏭️  Sessions already seeded");
  }
}

async function seedPersonalAccessTokens() {
  console.log("Seeding personal_access_tokens...");

  const countTokens = await prisma.personal_access_tokens.count();
  if (countTokens == 0) {
    const tokensData = personalAccessTokens.map((token) => {
      return {
        ...token,
        last_used_at: token.last_used_at ? new Date(token.last_used_at).toISOString() : null,
        expires_at: token.expires_at ? new Date(token.expires_at).toISOString() : null,
        created_at: new Date(token.created_at).toISOString(),
        updated_at: new Date(token.updated_at).toISOString()
      };
    });
    await prisma.personal_access_tokens.createMany({
      data: tokensData as unknown[]
    });
    console.log("✅ Personal access tokens seeded");
  } else {
    console.log("⏭️  Personal access tokens already seeded");
  }
}

async function _seedNotifications() {
  console.log("Seeding notifications...");

  const countNotifications = await prisma.notifications.count();
  if (countNotifications == 0) {
    const notificationsData = notifications.map((notification) => {
      return {
        ...notification,
        read_at: notification.read_at ? new Date(notification.read_at).toISOString() : null,
        created_at: new Date(notification.created_at).toISOString(),
        updated_at: new Date(notification.updated_at).toISOString()
      };
    });
    await prisma.notifications.createMany({
      data: notificationsData as unknown[]
    });
    console.log("✅ Notifications seeded");
  } else {
    console.log("⏭️  Notifications already seeded");
  }
}

async function seedNumeroSolicitudes() {
  console.log("Seeding numero_solicitudes...");

  const countNumero = await prisma.numero_solicitudes.count();
  if (countNumero == 0) {
    const numeroData = numeroSolicitudes.map((numero) => {
      return {
        ...numero,
        created_at: new Date(numero.created_at).toISOString(),
        updated_at: new Date(numero.updated_at).toISOString()
      };
    });
    await prisma.numero_solicitudes.createMany({
      data: numeroData as unknown[]
    });
    console.log("✅ Numero solicitudes seeded");
  } else {
    console.log("⏭️  Numero solicitudes already seeded");
  }
}

async function seedSolicitudesCredito() {
  console.log("Seeding solicitudes_credito...");

  const countSolicitudes = await prisma.solicitudes_credito.count();
  if (countSolicitudes == 0) {
    const solicitudesData = solicitudesCredito.map((solicitud) => {
      return {
        ...solicitud,
        pdf_generado: solicitud.pdf_generado
          ? {
            ...solicitud.pdf_generado,
            generated_at: solicitud.pdf_generado.generated_at
              ? new Date(solicitud.pdf_generado.generated_at).toISOString()
              : null
          }
          : null,
        created_at: new Date(solicitud.created_at).toISOString(),
        updated_at: new Date(solicitud.updated_at).toISOString(),
        fecha_radicado: solicitud.fecha_radicado
          ? new Date(solicitud.fecha_radicado).toISOString()
          : null
      };
    });
    await prisma.solicitudes_credito.createMany({
      data: solicitudesData as unknown[]
    });
    console.log("✅ Solicitudes credito seeded");
  } else {
    console.log("⏭️  Solicitudes credito already seeded");
  }
}

async function seedSolicitudSolicitante() {
  console.log("Seeding solicitud_solicitante...");

  const countSolicitante = await prisma.solicitud_solicitante.count();
  if (countSolicitante == 0) {
    const solicitanteData = solicitudSolicitante.map((solicitante) => {
      return {
        ...solicitante,
        fecha_nacimiento: solicitante.fecha_nacimiento
          ? new Date(solicitante.fecha_nacimiento).toISOString()
          : null,
        fecha_expedicion: solicitante.fecha_expedicion
          ? new Date(solicitante.fecha_expedicion).toISOString()
          : null,
        created_at: new Date(solicitante.created_at).toISOString(),
        updated_at: new Date(solicitante.updated_at).toISOString()
      };
    });
    await prisma.solicitud_solicitante.createMany({
      data: solicitanteData as unknown[]
    });
    console.log("✅ Solicitud solicitante seeded");
  } else {
    console.log("⏭️  Solicitud solicitante already seeded");
  }
}

async function seedSolicitudPayload() {
  console.log("Seeding solicitud_payload...");

  const countPayload = await prisma.solicitud_payload.count();
  if (countPayload == 0) {
    const payloadData = solicitudPayload.map((payload) => {
      return {
        ...payload,
        created_at: new Date(payload.created_at).toISOString(),
        updated_at: new Date(payload.updated_at).toISOString()
      };
    });
    await prisma.solicitud_payload.createMany({
      data: payloadData as unknown[]
    });
    console.log("✅ Solicitud payload seeded");
  } else {
    console.log("⏭️  Solicitud payload already seeded");
  }
}

async function seedSolicitudTimeline() {
  console.log("Seeding solicitud_timeline...");

  const countTimeline = await prisma.solicitud_timeline.count();
  if (countTimeline == 0) {
    const timelineData = solicitudTimeline.map((timeline) => {
      return {
        ...timeline,
        fecha: new Date(timeline.fecha).toISOString(),
        created_at: new Date(timeline.created_at).toISOString(),
        updated_at: new Date(timeline.updated_at).toISOString()
      };
    });
    await prisma.solicitud_timeline.createMany({
      data: timelineData as unknown[]
    });
    console.log("✅ Solicitud timeline seeded");
  } else {
    console.log("⏭️  Solicitud timeline already seeded");
  }
}

async function seedSolicitudDocumentos() {
  console.log("Seeding solicitud_documentos...");

  const countDocumentos = await prisma.solicitud_documentos.count();
  if (countDocumentos == 0) {
    const documentosData = solicitudDocumentos.map((documento) => {
      return {
        ...documento,
        deleted_at: documento.deleted_at ? new Date(documento.deleted_at).toISOString() : null,
        created_at: new Date(documento.created_at).toISOString(),
        updated_at: new Date(documento.updated_at).toISOString()
      };
    });
    await prisma.solicitud_documentos.createMany({
      data: documentosData as unknown[]
    });
    console.log("✅ Solicitud documentos seeded");
  } else {
    console.log("⏭️  Solicitud documentos already seeded");
  }
}

async function _seedPdfsGenerados() {
  console.log("Seeding pdfs_generados...");

  const countPdfs = await prisma.pdfs_generados.count();
  if (countPdfs == 0) {
    const pdfsData = pdfsGenerados.map((pdf) => {
      return {
        ...pdf,
        created_at: new Date(pdf.created_at).toISOString(),
        updated_at: new Date(pdf.updated_at).toISOString(),
        generado_en: {
          fecha: new Date(pdf.generado_en.fecha).toISOString(),
          usuario: pdf.generado_en.usuario,
          version: pdf.generado_en.version
        }
      };
    });
    await prisma.pdfs_generados.createMany({
      data: pdfsData as unknown[]
    });
    console.log("✅ PDFs generados seeded");
  } else {
    console.log("⏭️  PDFs generados already seeded");
  }
}

async function seedFirmantesSolicitud() {
  console.log("Seeding firmantes_solicitud...");

  const countFirmantes = await prisma.firmantes_solicitud.count();
  if (countFirmantes == 0) {
    const firmantesData = firmantesSolicitud.map((firmante) => {
      return {
        ...firmante,
        created_at: new Date(firmante.created_at).toISOString(),
        updated_at: new Date(firmante.updated_at).toISOString()
      };
    });
    await prisma.firmantes_solicitud.createMany({
      data: firmantesData as unknown[]
    });
    console.log("✅ Firmantes solicitud seeded");
  } else {
    console.log("⏭️  Firmantes solicitud already seeded");
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
