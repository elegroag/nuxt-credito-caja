import { out } from "../cli";
import { ROOT } from "../paths";
import { runBin } from "../runner";
import { defineCommand } from "../types";

export default defineCommand({
  name: "db:migrate:deploy",
  group: "Base de datos",
  description:
    "Aplica las migraciones pendientes (prisma migrate deploy, no interactivo)",
  usage: "db:migrate:deploy",
  async run() {
    out.info("Aplicando migraciones pendientes…");
    const code = await runBin(
      "npx",
      ["prisma", "migrate", "deploy", "--schema=./prisma/schema.prisma"],
      ROOT
    );
    if (code === 0) {
      out.success("Migraciones aplicadas. El esquema coincide con schema.prisma.");
    } else {
      out.error(
        "Falló la aplicación de migraciones. NO sigas con el seed ni el deploy."
      );
    }
    return code;
  }
});
