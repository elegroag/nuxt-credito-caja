import { out } from "../cli";
import { ROOT } from "../paths";
import { runTsx } from "../runner";
import { defineCommand } from "../types";

export default defineCommand({
  name: "db:ensure-schema",
  group: "Base de datos",
  description: "Asegura columnas conocidas faltantes vs schema.prisma (idempotente)",
  usage: "db:ensure-schema",
  async run() {
    out.info("Verificando columnas conocidas…");
    return await runTsx({
      cwd: ROOT,
      script: "prisma/seeders/ensure-schema.ts"
    });
  }
});
