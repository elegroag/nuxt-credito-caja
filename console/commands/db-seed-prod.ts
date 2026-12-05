import { out } from "../cli";
import { ROOT } from "../paths";
import { runTsx } from "../runner";
import { defineCommand } from "../types";

export default defineCommand({
  name: "db:seed:prod",
  group: "Base de datos",
  description: "Ejecuta el seed de producción (prisma/seeders/seed-production.ts)",
  usage: "db:seed:prod",
  async run() {
    out.info("Ejecutando seed de producción…");
    return await runTsx({
      cwd: ROOT,
      script: "prisma/seeders/seed-production.ts"
    });
  }
});
