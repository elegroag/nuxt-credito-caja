/**
 * Columnas conocidas que el schema Prisma tiene y que BD efímeras
 * (contenedor MySQL sin volumen) suelen perder.
 *
 * Uso: pnpm db:ensure-schema
 * También lo invoca seed-production al inicio.
 */
import type { PrismaClient } from "../generated/prisma/client";

type ColumnEnsure = {
  table: string
  column: string
  ddl: string
};

/** Lista canónica de parches de columnas (idempotente). */
export const knownMissingColumns: ColumnEnsure[] = [
  {
    table: "roles",
    column: "etiqueta",
    ddl: "ALTER TABLE roles ADD COLUMN etiqueta VARCHAR(45) NULL AFTER updated_at"
  },
  {
    table: "solicitudes_credito",
    column: "numero_comprobante",
    ddl: "ALTER TABLE solicitudes_credito ADD COLUMN numero_comprobante VARCHAR(20) NULL AFTER rol_en_solicitud"
  },
  {
    table: "firmantes_solicitud",
    column: "telefono",
    ddl: "ALTER TABLE firmantes_solicitud ADD COLUMN telefono VARCHAR(20) NULL AFTER updated_at"
  },
  {
    table: "firmantes_solicitud",
    column: "codigo_pais",
    ddl: "ALTER TABLE firmantes_solicitud ADD COLUMN codigo_pais VARCHAR(5) NULL AFTER telefono"
  }
];

async function columnExists(
  prisma: PrismaClient,
  table: string,
  column: string
): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<Array<{ COLUMN_NAME: string }>>(
    `SELECT COLUMN_NAME
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    table,
    column
  );
  return rows.length > 0;
}

export async function ensureKnownSchemaColumns(prisma: PrismaClient): Promise<{
  added: string[]
  skipped: string[]
}> {
  const added: string[] = [];
  const skipped: string[] = [];

  for (const item of knownMissingColumns) {
    const key = `${item.table}.${item.column}`;
    const exists = await columnExists(prisma, item.table, item.column);
    if (exists) {
      skipped.push(key);
      continue;
    }
    await prisma.$executeRawUnsafe(item.ddl);
    added.push(key);
  }

  return { added, skipped };
}
