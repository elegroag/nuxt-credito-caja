import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** Raíz del proyecto (www) */
export const ROOT = join(here, "..");

/** Carpeta de comandos de la consola */
export const COMMANDS_DIR = join(here, "commands");
