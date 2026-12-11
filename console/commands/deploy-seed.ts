import { existsSync } from "node:fs";
import { join } from "node:path";
import { color, out } from "../cli";
import { ROOT } from "../paths";
import { runBin, runTsx } from "../runner";
import { defineCommand } from "../types";

const PROVEEDORES_ENV = ".env.proveedores";
const TRUNCATE_SCRIPT = "prisma/seeders/truncate-for-deploy.ts";
const PROD_SEED_SCRIPT = "prisma/seed-production.ts";

export default defineCommand({
  name: "deploy:seed",
  group: "Deploy",
  description:
    "Migraciones + truncate de tablas + seed de parametrización y seeds privados de producción",
  usage: "deploy:seed --force",
  options: [
    {
      flag: "force",
      short: "f",
      description: "Confirma el vaciado destructivo de la base (obligatorio)"
    }
  ],
  async run({ options }) {
    if (options.force !== true) {
      out.error(
        "Este comando borra datos. Vuelve a ejecutarlo con --force (o -f)."
      );
      out.line("");
      out.line(
        color.dim(
          "Flujo: migrate deploy → truncate → parametrización + usuarios/APIs privados"
        )
      );
      out.line(color.dim(`Ejemplo: pnpm console deploy:seed --force`));
      return 1;
    }

    const proveedoresEnvPath = join(ROOT, PROVEEDORES_ENV);
    if (!existsSync(proveedoresEnvPath)) {
      out.error(`Falta ${PROVEEDORES_ENV} (credenciales del catálogo de APIs)`);
      out.line(
        color.dim(
          "Copia la plantilla: cp .env.proveedores.example .env.proveedores"
        )
      );
      return 1;
    }

    out.warn(
      `DATABASE_ENV=${process.env.DATABASE_ENV ?? "(sin definir)"} — se vaciarán tablas de aplicación.`
    );

    // Las migraciones van primero: el truncate y el seed necesitan que el
    // esquema ya exista (columnas, índices y unique compuestos).
    out.info("1/3 Migraciones (prisma migrate deploy)…");
    const migrateCode = await runBin(
      "npx",
      ["prisma", "migrate", "deploy", "--schema=./prisma/schema.prisma"],
      ROOT
    );
    if (migrateCode !== 0) {
      out.error(
        "Falló la aplicación de migraciones; no se ejecutará truncate ni seed."
      );
      return migrateCode;
    }

    out.info("2/3 Truncate…");
    const truncateCode = await runTsx({
      cwd: ROOT,
      script: TRUNCATE_SCRIPT
    });
    if (truncateCode !== 0) {
      out.error("Truncate falló; no se ejecutará el seed de producción.");
      return truncateCode;
    }

    out.info("3/3 Seed de producción (parametrización + privados)…");
    const seedCode = await runTsx({
      cwd: ROOT,
      script: PROD_SEED_SCRIPT
    });
    if (seedCode !== 0) {
      out.error("Seed de producción falló tras el truncate.");
      return seedCode;
    }

    out.success("Deploy seed completado.");
    return 0;
  }
});
