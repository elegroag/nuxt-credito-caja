/**
 * Utilidades de salida para la consola (sin dependencias).
 */
const isColorEnabled
  = process.env.NO_COLOR === undefined
    && process.env.TERM !== "dumb"
    && process.stdout.isTTY !== false;

const wrap = (open: string, close: string) => (text: string) =>
  isColorEnabled ? `\u001B[${open}m${text}\u001B[${close}m` : text;

export const color = {
  bold: wrap("1", "22"),
  dim: wrap("2", "22"),
  red: wrap("31", "39"),
  green: wrap("32", "39"),
  yellow: wrap("33", "39"),
  blue: wrap("34", "39"),
  cyan: wrap("36", "39"),
  gray: wrap("90", "39")
};

export const symbols = {
  success: "✔",
  error: "✖",
  warn: "⚠",
  info: "ℹ",
  arrow: "→"
};

export const out = {
  line: (msg = "") => console.log(msg),
  info: (msg: string) => console.log(`${color.cyan(symbols.info)} ${msg}`),
  success: (msg: string) => console.log(`${color.green(symbols.success)} ${msg}`),
  warn: (msg: string) => console.log(`${color.yellow(symbols.warn)} ${msg}`),
  error: (msg: string) => console.error(`${color.red(symbols.error)} ${msg}`),
  title: (msg: string) => console.log(color.bold(msg))
};

export function formatTable(rows: string[][], gap = 3): string {
  if (rows.length === 0) return "";
  const widths: number[] = [];
  for (const row of rows) {
    row.forEach((cell, i) => {
      widths[i] = Math.max(widths[i] ?? 0, cell.length);
    });
  }
  return rows
    .map(row =>
      row
        .map((cell, i) => {
          const isLast = i === row.length - 1;
          return isLast ? cell : cell.padEnd(widths[i]! + gap);
        })
        .join("")
    )
    .join("\n");
}
