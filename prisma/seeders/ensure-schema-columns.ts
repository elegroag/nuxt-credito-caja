/**
 * Columnas e índices conocidos que el schema Prisma tiene y que BD efímeras
 * (contenedor MySQL sin volumen) o deploys parciales suelen desalinear.
 *
 * Uso: pnpm db:ensure-schema
 * También lo invocan seed-production y seed-database al inicio.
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

async function tableExists(prisma: PrismaClient, table: string): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<Array<{ TABLE_NAME: string }>>(
    `SELECT TABLE_NAME
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?`,
    table
  );
  return rows.length > 0;
}

async function indexExists(
  prisma: PrismaClient,
  table: string,
  indexName: string
): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<Array<{ INDEX_NAME: string }>>(
    `SELECT INDEX_NAME
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND INDEX_NAME = ?
     LIMIT 1`,
    table,
    indexName
  );
  return rows.length > 0;
}

/**
 * Alinea índices de api_proveedor al schema actual:
 * - quita unique legacy solo en `codigo`
 * - asegura unique compuesto `(codigo, ambiente)`
 */
async function ensureApiProveedorIndexes(prisma: PrismaClient): Promise<{
  added: string[]
  skipped: string[]
}> {
  const added: string[] = [];
  const skipped: string[] = [];
  const table = "api_proveedor";
  const legacyUnique = "api_proveedor_codigo_unique";
  const compositeUnique = "api_proveedor_codigo_ambiente_unique";

  if (!(await tableExists(prisma, table))) {
    skipped.push(`${table} (tabla ausente)`);
    return { added, skipped };
  }

  if (await indexExists(prisma, table, legacyUnique)) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE \`${table}\` DROP INDEX \`${legacyUnique}\``
    );
    added.push(`${table} DROP INDEX ${legacyUnique}`);
  } else {
    skipped.push(`${table}.${legacyUnique}`);
  }

  if (await indexExists(prisma, table, compositeUnique)) {
    skipped.push(`${table}.${compositeUnique}`);
    return { added, skipped };
  }

  const dupes = await prisma.$queryRawUnsafe<
    Array<{ codigo: string, ambiente: string, n: bigint | number }>
  >(
    `SELECT codigo, ambiente, COUNT(*) AS n
     FROM \`${table}\`
     GROUP BY codigo, ambiente
     HAVING COUNT(*) > 1
     LIMIT 5`
  );

  if (dupes.length > 0) {
    const sample = dupes
      .map(d => `${d.codigo}/${d.ambiente}×${String(d.n)}`)
      .join(", ");
    throw new Error(
      `No se puede crear ${compositeUnique}: hay filas duplicadas (codigo, ambiente): ${sample}`
    );
  }

  await prisma.$executeRawUnsafe(
    `ALTER TABLE \`${table}\` ADD UNIQUE INDEX \`${compositeUnique}\` (codigo, ambiente)`
  );
  added.push(`${table} ADD UNIQUE ${compositeUnique} (codigo, ambiente)`);

  return { added, skipped };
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

  const indexes = await ensureApiProveedorIndexes(prisma);
  added.push(...indexes.added);
  skipped.push(...indexes.skipped);

  return { added, skipped };
}
