import { spawn } from "node:child_process";

export interface RunScriptOptions {
  cwd: string
  /** Archivo TS a ejecutar con tsx */
  script: string
  args?: string[]
  env?: Record<string, string>
}

/**
 * Ejecuta un script TS con `tsx` como subproceso.
 * Se usa para seeders que corren `main()` al importarse y hacen `process.exit`.
 */
export function runTsx(options: RunScriptOptions): Promise<number> {
  const { cwd, script, args = [], env = {} } = options;

  return new Promise((resolve, reject) => {
    const child = spawn("tsx", [script, ...args], {
      cwd,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: { ...process.env, ...env }
    });

    child.on("error", reject);
    child.on("close", code => resolve(code ?? 1));
  });
}

/** Ejecuta un binario (p. ej. `prisma`) como subproceso. */
export function runBin(
  bin: string,
  args: string[],
  cwd: string
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd,
      stdio: "inherit",
      shell: process.platform === "win32"
    });

    child.on("error", reject);
    child.on("close", code => resolve(code ?? 1));
  });
}
