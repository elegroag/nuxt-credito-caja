/**
 * Asegura columnas e índices conocidos faltantes vs schema.prisma (idempotente).
 *
 * Uso: pnpm db:ensure-schema
 */
import prisma from "../lib/prisma.ts";
import { ensureKnownSchemaColumns } from "./seeders/ensure-schema-columns";

async function main() {
  const info = await prisma.$queryRawUnsafe<
    Array<{ db: string, hostname: string }>
  >("SELECT DATABASE() AS db, @@hostname AS hostname");

  console.log("Ensuring known schema columns/indexes...");
  console.log("Target:", info[0]);
  console.log("DATABASE_ENV:", process.env.DATABASE_ENV);

  const { added, skipped } = await ensureKnownSchemaColumns(prisma);

  if (added.length === 0) {
    console.log(`✅ Nada que agregar (${skipped.length} ya presentes)`);
  } else {
    console.log(`✅ Aplicados (${added.length}):`);
    for (const item of added) console.log(`  + ${item}`);
    if (skipped.length > 0) {
      console.log(`⏭️  Ya existían (${skipped.length}): ${skipped.join(", ")}`);
    }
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
