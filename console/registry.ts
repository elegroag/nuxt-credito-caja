import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { CommandDefinition } from "./types";

/** Carga todos los comandos de `console/commands/*.ts` (excepto plantillas). */
export async function loadCommands(dir: string): Promise<CommandDefinition[]> {
  const commands: CommandDefinition[] = [];

  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return commands;
  }

  for (const entry of entries.sort()) {
    if (!entry.endsWith(".ts") && !entry.endsWith(".js")) continue;
    if (entry.endsWith(".template.ts")) continue;
    if (entry.startsWith("_")) continue;

    const full = join(dir, entry);
    if (!statSync(full).isFile()) continue;

    const mod = (await import(pathToFileURL(full).href)) as {
      default?: CommandDefinition
      command?: CommandDefinition
    };

    const cmd = mod.default ?? mod.command;
    if (!cmd?.name || typeof cmd.run !== "function") continue;
    commands.push(cmd);
  }

  return commands;
}

export function findCommand(
  commands: CommandDefinition[],
  name: string
): CommandDefinition | undefined {
  return commands.find(c => c.name === name);
}
