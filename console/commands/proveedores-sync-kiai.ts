import { out } from "../cli";
import { ROOT } from "../paths";
import { runTsx } from "../runner";
import { defineCommand } from "../types";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { color } from "../cli";

/** Alias de `proveedores:sync` (compatibilidad). */
export default defineCommand({
  name: "proveedores:sync-kiai",
  group: "Proveedores",
  description:
    "Alias de proveedores:sync (catálogo completo; FIRMAPLUS inactivo)",
  usage: "proveedores:sync-kiai",
  async run() {
    const envPath = join(ROOT, ".env.proveedores");
    if (!existsSync(envPath)) {
      out.error("Falta .env.proveedores");
      out.line(
        color.dim(
          "Copia la plantilla: cp .env.proveedores.example .env.proveedores"
        )
      );
      return 1;
    }

    out.warn("proveedores:sync-kiai es alias de proveedores:sync");
    return await runTsx({
      cwd: ROOT,
      script: "prisma/seeders/sync-api-proveedores.ts"
    });
  }
});
