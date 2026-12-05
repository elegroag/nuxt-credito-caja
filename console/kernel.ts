import { color, formatTable, out } from "./cli";
import { parseArgs } from "./parser";
import { COMMANDS_DIR } from "./paths";
import { findCommand, loadCommands } from "./registry";
import type { CommandDefinition } from "./types";

const VERSION = "1.0.0";

function printHeader() {
  out.line(color.bold("Comfaca Créditos — Console"));
  out.line(color.gray("versión " + VERSION + " · node " + process.version));
  out.line();
}

function printList(commands: CommandDefinition[]) {
  out.line(color.bold("Uso:"));
  out.line("  pnpm console <comando> [argumentos] [opciones]");
  out.line();
  out.line(color.bold("Comandos disponibles:"));

  const groups = new Map<string, CommandDefinition[]>();
  for (const cmd of commands) {
    const group = cmd.group || "General";
    const list = groups.get(group) ?? [];
    list.push(cmd);
    groups.set(group, list);
  }

  for (const [group, list] of groups) {
    out.line();
    out.line(color.yellow(group));
    out.line(
      formatTable(
        list.map(cmd => ["  " + color.green(cmd.name), color.gray(cmd.description)])
      )
    );
  }

  out.line();
  out.line(color.gray("Opciones globales:"));
  out.line(
    formatTable([
      ["  -h, --help", color.gray("Mostrar ayuda")],
      ["  -V, --version", color.gray("Mostrar versión")]
    ])
  );
  out.line();
}

function printCommandHelp(cmd: CommandDefinition) {
  out.line(color.bold(cmd.name));
  out.line(color.gray(cmd.description));
  out.line();
  out.line(color.bold("Uso:"));
  out.line("  pnpm console " + (cmd.usage || cmd.name));
  if (cmd.options?.length) {
    out.line();
    out.line(color.bold("Opciones:"));
    out.line(
      formatTable(
        cmd.options.map(opt => {
          const short = opt.short ? "-" + opt.short + ", " : "    ";
          const value = opt.value ? " <valor>" : "";
          return [
            "  " + short + "--" + opt.flag + value,
            color.gray(opt.description)
          ];
        })
      )
    );
  }
  out.line();
}

function suggest(name: string, commands: CommandDefinition[]): string | undefined {
  const base = name.split(":")[0] ?? name;
  const match = commands.find(
    c => c.name === base || c.name.startsWith(base + ":")
  );
  return match?.name;
}

export async function run(argv: string[]): Promise<number> {
  const commands = await loadCommands(COMMANDS_DIR);

  if (argv.length === 0) {
    printHeader();
    printList(commands);
    return 0;
  }

  const first = argv[0]!;

  if (first === "-V" || first === "--version") {
    out.line(VERSION);
    return 0;
  }

  if (first === "list" || first === "-h" || first === "--help" || first === "help") {
    if (first === "help" && argv[1]) {
      const target = findCommand(commands, argv[1]);
      if (target) {
        printCommandHelp(target);
        return 0;
      }
    }
    printHeader();
    printList(commands);
    return 0;
  }

  const cmd = findCommand(commands, first);
  if (!cmd) {
    out.error("Comando desconocido: " + first);
    const hint = suggest(first, commands);
    if (hint) out.warn("¿Quisiste decir \"" + hint + "\"?");
    out.line(color.gray("Usa `pnpm console list` para ver los comandos."));
    return 1;
  }

  const parsed = parseArgs(argv.slice(1), cmd.options);

  if (parsed.options.help === true) {
    printCommandHelp(cmd);
    return 0;
  }

  if (parsed.unknown.length > 0) {
    out.warn("Opciones no reconocidas: " + parsed.unknown.join(", "));
  }

  const started = Date.now();
  try {
    const code = await cmd.run({
      name: cmd.name,
      args: parsed.args,
      options: parsed.options
    });
    const elapsed = ((Date.now() - started) / 1000).toFixed(2);
    if (typeof code === "number" && code !== 0) {
      out.error("\"" + cmd.name + "\" terminó con código " + code + " (" + elapsed + "s)");
      return code;
    }
    out.line();
    out.success(cmd.name + " completado en " + elapsed + "s");
    return 0;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    out.error("\"" + cmd.name + "\" falló: " + message);
    if (process.env.CONSOLE_DEBUG && error instanceof Error) {
      console.error(error.stack);
    }
    return 1;
  }
}
