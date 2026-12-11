/**
 * Seed de producción: parametrización del sistema + usuarios operativos.
 * No inserta datos demo (solicitudes, sesiones, tokens, empresas de prueba).
 *
 * Uso: pnpm db:seed:prod
 * Variables: SEED_DEFAULT_PASSWORD (requerida en espíritu), SEED_ADMIN_PASSWORD (opcional),
 *            SEED_FORCE_PASSWORD=true para resetear hashes al re-ejecutar.
 */
import bcrypt from "bcryptjs";
import prisma from "../lib/prisma.ts";
import { configurations } from "./seeders/configurations.seed";
import { seedCmsContenido } from "./seeders/cms-contenido.seed";
import { empresasConvenio } from "./seeders/empresas-convenio.seed";
import { estadosSolicitud } from "./seeders/estados-solicitud.seed";
import { modulesSeed, routePermissionsSeed } from "./seeders/modules.seed";
import { permissions, rolePermissionMap } from "./seeders/permissions.seed";
import { roles } from "./seeders/roles.seed";
import { tipoDocumentos } from "./seeders/tipo-documentos.seed";
import { productionUsers } from "./seeders/users-production.seed";
import { seedApiProveedores } from "./seeders/api-proveedores.seed";
import { ensureKnownSchemaColumns } from "./seeders/ensure-schema-columns";

function resolvePassword(isAdmin?: boolean): string {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD?.trim();

  if (isAdmin && adminPassword) return adminPassword;
  if (defaultPassword) return defaultPassword;

  console.warn(
    "⚠️  SEED_DEFAULT_PASSWORD no definida; usando fallback temporal. Cámbiala en producción."
  );
  return "Admin123$.";
}

async function main() {
  console.log("Seeding production (parametrización + usuarios operativos)...");

  console.log("Verificando columnas/índices mínimos de schema...");
  const schemaResult = await ensureKnownSchemaColumns(prisma);
  if (schemaResult.added.length > 0) {
    console.log(`  + aplicados: ${schemaResult.added.join(", ")}`);
  }
  console.log("✅ Schema mínimo verificado");

  await seedEstadosSolicitud();
  await seedRoles();
  await seedPermissions();
  await seedRolePermissions();
  await seedModules();
  await seedModulePermissions();
  await seedRoutePermissions();
  await seedTipoDocumentos();
  await seedEmpresasConvenio();
  await seedConfigurations();
  const apiCatalogo = await seedApiProveedores(prisma);
  console.log(
    `✅ APIs externas seeded (${apiCatalogo.proveedores} proveedores, ${apiCatalogo.endpoints} endpoints)`
  );
  const cmsCount = await seedCmsContenido(prisma);
  console.log(`✅ CMS dinámico (${cmsCount} campos) seeded`);
  await seedProductionUsers();

  console.log("✅ Seed de producción completado");
}

async function seedEmpresasConvenio() {
  console.log("Seeding empresas_convenio...");
  const now = new Date().toISOString();

  for (const empresa of empresasConvenio) {
    const { id: _id, ...rest } = empresa;
    await prisma.empresas_convenio.upsert({
      where: { nit: BigInt(empresa.nit) },
      create: {
        nit: BigInt(empresa.nit),
        razon_social: rest.razon_social,
        fecha_convenio: new Date(rest.fecha_convenio),
        fecha_vencimiento: new Date(rest.fecha_vencimiento),
        estado: rest.estado as "Activo" | "Inactivo" | "Suspendido" | "Vencido",
        representante_documento: rest.representante_documento,
        representante_nombre: rest.representante_nombre,
        telefono: rest.telefono,
        correo: rest.correo,
        direccion: rest.direccion,
        ciudad: rest.ciudad,
        departamento: rest.departamento,
        sector_economico: rest.sector_economico,
        numero_empleados: rest.numero_empleados,
        tipo_empresa: rest.tipo_empresa,
        descripcion: rest.descripcion,
        notas_internas: rest.notas_internas,
        created_at: new Date(rest.created_at).toISOString(),
        updated_at: new Date(rest.updated_at).toISOString()
      },
      update: {
        razon_social: rest.razon_social,
        fecha_convenio: new Date(rest.fecha_convenio),
        fecha_vencimiento: new Date(rest.fecha_vencimiento),
        estado: rest.estado as "Activo" | "Inactivo" | "Suspendido" | "Vencido",
        representante_documento: rest.representante_documento,
        representante_nombre: rest.representante_nombre,
        telefono: rest.telefono,
        correo: rest.correo,
        direccion: rest.direccion,
        ciudad: rest.ciudad,
        departamento: rest.departamento,
        sector_economico: rest.sector_economico,
        numero_empleados: rest.numero_empleados,
        tipo_empresa: rest.tipo_empresa,
        descripcion: rest.descripcion,
        notas_internas: rest.notas_internas,
        updated_at: now
      }
    });
  }
  console.log(`✅ Empresas convenio seeded (${empresasConvenio.length}, upsert por NIT)`);
}

async function seedEstadosSolicitud() {
  console.log("Seeding estados_solicitud...");
  for (const estado of estadosSolicitud) {
    await prisma.estados_solicitud.upsert({
      where: { id: estado.id },
      create: {
        id: estado.id,
        nombre: estado.nombre,
        descripcion: estado.descripcion,
        orden: estado.orden,
        color: estado.color,
        activo: estado.activo,
        created_at: estado.created_at ? new Date(estado.created_at) : new Date(),
        updated_at: estado.updated_at ? new Date(estado.updated_at) : new Date()
      },
      update: {
        nombre: estado.nombre,
        descripcion: estado.descripcion,
        orden: estado.orden,
        color: estado.color,
        activo: estado.activo,
        updated_at: new Date()
      }
    });
  }
  console.log(`✅ Estados de solicitud seeded (${estadosSolicitud.length})`);
}

async function seedRoles() {
  console.log("Seeding roles...");

  const legacyCodeudor = await prisma.roles.findUnique({ where: { nombre: "codeudor" } });
  const modernCodeudor = await prisma.roles.findUnique({ where: { nombre: "user_codeudor" } });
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
    console.log(
      "⏭️  Rol legacy 'codeudor' omitido: 'user_codeudor' ya está registrado"
    );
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

  const rows: Array<{ role_id: bigint, permission_id: bigint }> = [];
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

  const rows: Array<{ module_id: bigint, permission_id: bigint }> = [];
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
  for (const tipo of tipoDocumentos) {
    await prisma.tipo_documentos.upsert({
      where: { tipo: tipo.tipo },
      create: {
        tipo: tipo.tipo,
        detalle: tipo.detalle,
        orden: tipo.orden,
        activo: tipo.activo,
        created_at: new Date(tipo.created_at).toISOString(),
        updated_at: new Date(tipo.updated_at).toISOString()
      },
      update: {
        detalle: tipo.detalle,
        orden: tipo.orden,
        activo: tipo.activo,
        updated_at: new Date().toISOString()
      }
    });
  }
  console.log(`✅ Tipo documentos seeded (${tipoDocumentos.length})`);
}

async function seedConfigurations() {
  console.log("Seeding configurations...");
  const now = new Date().toISOString();

  for (const config of configurations) {
    const existing = await prisma.configurations.findUnique({
      where: { clave: config.clave }
    });

    if (!existing) {
      await prisma.configurations.create({
        data: {
          clave: config.clave,
          valor: config.valor,
          descripcion: config.descripcion,
          tipo: config.tipo,
          categoria: config.categoria,
          editable: config.editable,
          required: config.required,
          created_at: now,
          updated_at: now
        }
      });
    } else {
      // Preserva valor ya ajustado en producción; solo sincroniza metadatos.
      await prisma.configurations.update({
        where: { clave: config.clave },
        data: {
          descripcion: config.descripcion,
          tipo: config.tipo,
          categoria: config.categoria,
          editable: config.editable,
          required: config.required,
          updated_at: now
        }
      });
    }
  }
  console.log(`✅ Configurations seeded (${configurations.length}, valores existentes preservados)`);
}

async function seedProductionUsers() {
  console.log("Seeding production users...");
  const forcePassword = process.env.SEED_FORCE_PASSWORD === "true";
  const now = new Date().toISOString();

  for (const user of productionUsers) {
    const password = resolvePassword(user.isAdmin);
    const passwordHash = bcrypt.hashSync(password, 10);
    const existing = await prisma.users.findUnique({
      where: { username: user.username }
    });

    if (!existing) {
      await prisma.users.create({
        data: {
          username: user.username,
          email: user.email,
          full_name: user.full_name,
          phone: user.phone,
          roles: user.roles,
          disabled: false,
          is_active: true,
          tipo_documento: user.tipo_documento,
          numero_documento: user.numero_documento,
          nombres: user.nombres,
          apellidos: user.apellidos,
          password_hash: passwordHash,
          email_verified_at: now,
          pin_verification: user.pin_verification,
          created_at: now,
          updated_at: now
        }
      });
      console.log(`  + creado: ${user.username}`);
      continue;
    }

    await prisma.users.update({
      where: { username: user.username },
      data: {
        email: user.email,
        full_name: user.full_name,
        phone: user.phone,
        roles: user.roles,
        disabled: false,
        is_active: true,
        tipo_documento: user.tipo_documento,
        numero_documento: user.numero_documento,
        nombres: user.nombres,
        apellidos: user.apellidos,
        pin_verification: user.pin_verification,
        ...(forcePassword ? { password_hash: passwordHash } : {}),
        updated_at: now
      }
    });
    console.log(
      `  ~ actualizado: ${user.username}${forcePassword ? " (password forzado)" : ""}`
    );
  }
  console.log(`✅ Production users seeded (${productionUsers.length})`);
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
