/**
 * Sincroniza el catálogo `api_proveedor` / `api_endpoint` desde `.env.proveedores`.
 * Una fila por (codigo, ambiente); solo una activa por codigo (FIRMAPLUS nunca).
 *
 * Uso: pnpm console proveedores:sync
 */
import prisma from "../../lib/prisma.ts";
import {
  buildApiProveedores,
  loadProveedoresEnv,
  seedApiProveedores
} from "./api-proveedores.seed.ts";

loadProveedoresEnv();

async function main() {
  console.log("Sync catálogo de proveedores…");
  console.log(`DATABASE_ENV=${process.env.DATABASE_ENV ?? "(sin definir)"}`);

  const preview = buildApiProveedores();
  if (preview.length === 0) {
    throw new Error(
      "Ningún proveedor construible: revisa hosts en .env.proveedores"
    );
  }

  for (const row of preview) {
    console.log(
      `  · ${row.codigo}/${row.ambiente} host=${row.host} activo=${row.activo}`
    );
  }

  const result = await seedApiProveedores(prisma);
  console.log(
    `✅ Sync completado (${result.proveedores} filas, ${result.endpoints} endpoints)`
  );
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
