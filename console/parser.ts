import type { CommandOption } from "./types";

export interface ParsedArgs {
  args: string[]
  options: Record<string, string | boolean>
  unknown: string[]
}

const splitFlag = (raw: string): [string, string | undefined] => {
  const idx = raw.indexOf("=");
  if (idx === -1) return [raw, undefined];
  return [raw.slice(0, idx), raw.slice(idx + 1)];
};

/** Parser mínimo: `--flag`, `--flag=valor`, `--flag valor`, `-f valor`, `--no-flag`. */
export function parseArgs(
  argv: string[],
  definitions: CommandOption[] = []
): ParsedArgs {
  const byFlag = new Map<string, CommandOption>();
  const byShort = new Map<string, CommandOption>();
  for (const def of definitions) {
    byFlag.set(def.flag, def);
    if (def.short) byShort.set(def.short, def);
  }

  const args: string[] = [];
  const options: Record<string, string | boolean> = {};
  const unknown: string[] = [];

  for (const def of definitions) {
    if (def.default !== undefined) options[def.flag] = def.default;
  }

  let passthrough = false;

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;

    if (passthrough) {
      args.push(token);
      continue;
    }
    if (token === "--") {
      passthrough = true;
      continue;
    }

    if (token.startsWith("--")) {
      const [flagName, inlineValue] = splitFlag(token.slice(2));

      if (flagName.startsWith("no-")) {
        options[flagName.slice(3)] = false;
        continue;
      }

      const def = byFlag.get(flagName);
      if (!def) {
        unknown.push(token);
        continue;
      }

      if (!def.value) {
        options[def.flag] = true;
        continue;
      }

      if (inlineValue !== undefined) {
        options[def.flag] = inlineValue;
        continue;
      }

      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("-")) {
        options[def.flag] = next;
        i++;
      } else {
        options[def.flag] = true;
      }
      continue;
    }

    if (token.startsWith("-") && token.length > 1) {
      const def = byShort.get(token.slice(1));
      if (!def) {
        unknown.push(token);
        continue;
      }

      if (!def.value) {
        options[def.flag] = true;
        continue;
      }

      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("-")) {
        options[def.flag] = next;
        i++;
      } else {
        options[def.flag] = true;
      }
      continue;
    }

    args.push(token);
  }

  return { args, options, unknown };
}

export function optionString(
  options: Record<string, string | boolean>,
  flag: string
): string | undefined {
  const value = options[flag];
  return typeof value === "string" ? value : undefined;
}

export function optionBool(
  options: Record<string, string | boolean>,
  flag: string
): boolean {
  return options[flag] === true || options[flag] === "true";
}
