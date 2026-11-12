/**
 * Asegura columnas conocidas faltantes vs schema.prisma (idempotente).
 *
 * Uso: pnpm db:ensure-schema
 */
import prisma from "../../lib/prisma.ts";
import { ensureKnownSchemaColumns } from "./ensure-schema-columns";

async function main() {
  const info = await prisma.$queryRawUnsafe<
    Array<{ db: string, hostname: string }>
  >("SELECT DATABASE() AS db, @@hostname AS hostname");

  console.log("Ensuring known schema columns...");
  console.log("Target:", info[0]);
  console.log("DATABASE_ENV:", process.env.DATABASE_ENV);

  const { added, skipped } = await ensureKnownSchemaColumns(prisma);

  if (added.length === 0) {
    console.log(`✅ Nada que agregar (${skipped.length} ya presentes)`);
  } else {
    console.log(`✅ Agregadas (${added.length}):`);
    for (const col of added) console.log(`  + ${col}`);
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
