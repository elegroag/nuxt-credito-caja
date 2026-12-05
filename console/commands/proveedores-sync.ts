import { existsSync } from "node:fs";
import { join } from "node:path";
import { color, out } from "../cli";
import { ROOT } from "../paths";
import { runTsx } from "../runner";
import { defineCommand } from "../types";

const ENV_FILE = ".env.proveedores";
const SYNC_SCRIPT = "prisma/seeders/sync-api-proveedores.ts";

export default defineCommand({
  name: "proveedores:sync",
  group: "Proveedores",
  description:
    "Sincroniza el catálogo de APIs desde .env.proveedores (FIRMAPLUS queda inactivo)",
  usage: "proveedores:sync",
  async run() {
    const envPath = join(ROOT, ENV_FILE);
    if (!existsSync(envPath)) {
      out.error(`Falta ${ENV_FILE}`);
      out.line(
        color.dim(
          "Copia la plantilla: cp .env.proveedores.example .env.proveedores"
        )
      );
      return 1;
    }

    out.info(`Cargando credenciales desde ${ENV_FILE}…`);
    out.info("Sync SISU / KIAI / FIRMAPLUS / FLASKPDF / SMTP…");

    return await runTsx({
      cwd: ROOT,
      script: SYNC_SCRIPT
    });
  }
});
