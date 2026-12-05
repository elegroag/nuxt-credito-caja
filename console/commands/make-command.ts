import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { color, out } from "../cli";
import { COMMANDS_DIR } from "../paths";
import { defineCommand } from "../types";

const toKebab = (value: string): string =>
  value
    .trim()
    .replace(/[:\s]+/g, "-")
    .replace(/([a-z\d])([A-Z])/g, "$1-$2")
    .toLowerCase();

const buildTemplate = (name: string): string => {
  const lines = [
    'import { out } from "../cli";',
    'import { defineCommand } from "../types";',
    "",
    "export default defineCommand({",
    '  name: "' + name + '",',
    '  group: "General",',
    '  description: "Descripción del comando ' + name + '",',
    '  usage: "' + name + ' [argumentos]",',
    "  options: [",
    '    { flag: "force", short: "f", description: "Forzar ejecución" }',
    "  ],",
    "  async run({ args, options }) {",
    '    out.info("Ejecutando ' + name + '…");',
    '    out.line("args: " + JSON.stringify(args));',
    '    out.line("options: " + JSON.stringify(options));',
    "    return 0;",
    "  }",
    "});",
    ""
  ];
  return lines.join("\n");
};

export default defineCommand({
  name: "make:command",
  group: "Generadores",
  description: "Crea un nuevo comando en console/commands",
  usage: "make:command <nombre> [--force]",
  options: [
    { flag: "force", short: "f", description: "Sobrescribir si ya existe" }
  ],
  run({ args, options }) {
    const rawName = args[0];
    if (!rawName) {
      out.error("Debes indicar el nombre del comando.");
      out.line(color.gray("Ejemplo: pnpm console make:command db:reset"));
      return 1;
    }

    const fileName = toKebab(rawName);
    const relative = "console/commands/" + fileName + ".ts";
    const filePath = join(COMMANDS_DIR, fileName + ".ts");

    if (existsSync(filePath) && options.force !== true) {
      out.error("Ya existe: " + relative);
      out.line(color.gray("Usa --force para sobrescribir."));
      return 1;
    }

    writeFileSync(filePath, buildTemplate(rawName.trim()), "utf8");
    out.success("Comando creado: " + relative);
    out.line(color.gray("Invócalo con: pnpm console " + rawName.trim()));
    return 0;
  }
});
