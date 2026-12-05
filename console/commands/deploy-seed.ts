import { existsSync } from "node:fs";
import { join } from "node:path";
import { color, out } from "../cli";
import { ROOT } from "../paths";
import { runTsx } from "../runner";
import { defineCommand } from "../types";

const PRIVATE_API_SEED = "prisma/seeders/api-proveedores.seed.ts";
const TRUNCATE_SCRIPT = "prisma/seeders/truncate-for-deploy.ts";
const PROD_SEED_SCRIPT = "prisma/seeders/seed-production.ts";

export default defineCommand({
  name: "deploy:seed",
  group: "Deploy",
  description:
    "Truncate de tablas + seed de parametrización y seeds privados de producción",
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
          "Flujo: truncate → ensure-schema (vía seed-prod) → parametrización + usuarios/APIs privados"
        )
      );
      out.line(color.dim(`Ejemplo: pnpm console deploy:seed --force`));
      return 1;
    }

    const privateSeedPath = join(ROOT, PRIVATE_API_SEED);
    if (!existsSync(privateSeedPath)) {
      out.error(`Falta el seed privado: ${PRIVATE_API_SEED}`);
      out.line(
        color.dim(
          "Copia la plantilla: cp prisma/seeders/api-proveedores.seed.example.ts prisma/seeders/api-proveedores.seed.ts"
        )
      );
      return 1;
    }

    out.warn(
      `DATABASE_ENV=${process.env.DATABASE_ENV ?? "(sin definir)"} — se vaciarán tablas de aplicación.`
    );
    out.info("1/2 Truncate…");
    const truncateCode = await runTsx({
      cwd: ROOT,
      script: TRUNCATE_SCRIPT
    });
    if (truncateCode !== 0) {
      out.error("Truncate falló; no se ejecutará el seed de producción.");
      return truncateCode;
    }

    out.info("2/2 Seed de producción (parametrización + privados)…");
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
