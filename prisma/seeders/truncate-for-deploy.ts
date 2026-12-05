/**
 * Vacía tablas de aplicación antes de un seed de deploy.
 * Usa TRUNCATE con FOREIGN_KEY_CHECKS=0 (MariaDB/MySQL) para respetar FKs
 * y reiniciar AUTO_INCREMENT.
 *
 * Uso: tsx prisma/seeders/truncate-for-deploy.ts
 *      (también lo invoca `pnpm console deploy:seed --force`)
 */
import prisma from "../../lib/prisma.ts";

/**
 * Orden: hijas primero por claridad; con FK checks off el orden no importa.
 * Incluye tablas de dominio + parametrización + catálogo privado.
 */
export const DEPLOY_TRUNCATE_TABLES = [
  // Solicitudes y satélites
  "solicitud_documentos",
  "firmantes_solicitud",
  "solicitud_timeline",
  "solicitud_payload",
  "solicitud_solicitante",
  "solicitudes_credito",
  "numero_solicitudes",
  "pdfs_generados",
  "procesos_firma",
  "firmar_anexos",
  // Usuarios y auth
  "usuarios_codeudores",
  "password_resets",
  "sessions",
  "personal_access_tokens",
  "notifications",
  "users",
  // Catálogo APIs (privado)
  "api_endpoint",
  "api_proveedor",
  // RBAC / menú
  "route_permissions",
  "module_permissions",
  "role_permissions",
  "modules",
  "permissions",
  "roles",
  // Parametrización
  "configurations",
  "tipo_documentos",
  "estados_solicitud",
  "empresas_convenio"
] as const;

export async function truncateForDeploy(
  client: typeof prisma = prisma
): Promise<string[]> {
  const truncated: string[] = [];

  await client.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
  try {
    for (const table of DEPLOY_TRUNCATE_TABLES) {
      await client.$executeRawUnsafe(`TRUNCATE TABLE \`${table}\``);
      truncated.push(table);
    }
  } finally {
    await client.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");
  }

  return truncated;
}

async function main() {
  console.log("Truncate for deploy…");
  console.log(`DATABASE_ENV=${process.env.DATABASE_ENV ?? "(sin definir)"}`);

  const tables = await truncateForDeploy();
  for (const table of tables) {
    console.log(`  ✂ ${table}`);
  }
  console.log(`✅ Truncate completado (${tables.length} tablas)`);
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
