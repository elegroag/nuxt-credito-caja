import { out } from "../cli";
import { ROOT } from "../paths";
import { runTsx } from "../runner";
import { defineCommand } from "../types";

export default defineCommand({
  name: "db:seed",
  group: "Base de datos",
  description: "Ejecuta el seed de desarrollo (prisma/seeders/seed-database.ts)",
  usage: "db:seed",
  async run() {
    out.info("Ejecutando seed de desarrollo…");
    return await runTsx({
      cwd: ROOT,
      script: "prisma/seeders/seed-database.ts"
    });
  }
});
