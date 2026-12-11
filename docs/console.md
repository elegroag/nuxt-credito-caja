# Console CLI (`pnpm console`)

CLI de proyecto inspirada en **Laravel Artisan**: un único punto de entrada para comandos de mantenimiento, seeds y generadores, invocable con **pnpm**.

> Equivalente conceptual a `php artisan …`, pero en este stack es **`pnpm console …`** (Node/TypeScript + `tsx`). No usa PHP.

---

## Tabla de contenidos

- [Inicio rápido](#inicio-rápido)
- [Flujo de ejecución](#flujo-de-ejecución)
- [Uso diario](#uso-diario)
- [Comandos incluidos](#comandos-incluidos)
- [Crear un comando nuevo](#crear-un-comando-nuevo)
- [Estructura del código](#estructura-del-código)
- [Convenciones](#convenciones)
- [Variables de entorno](#variables-de-entorno)
- [Relación con scripts de package.json](#relación-con-scripts-de-packagejson)
- [Solución de problemas](#solución-de-problemas)

---

## Inicio rápido

Desde la carpeta `www`:

```bash
# Listar comandos
pnpm console
pnpm console list

# Ayuda de un comando
pnpm console help db:seed

# Ejecutar
pnpm console db:seed
pnpm console db:seed:prod
pnpm console db:migrate:deploy

# Generar un comando nuevo
pnpm console make:command mi:comando

# Deploy: truncate + seed param/producción (destructivo)
pnpm console deploy:seed --force
```

Script en `package.json`:

```json
"console": "tsx console/index.ts"
```

---

## Flujo de ejecución

```
pnpm console <comando> [args] [opciones]
        │
        ▼
┌─────────────────────┐
│  console/index.ts   │  carga dotenv (.env)
└──────────┬──────────┘
           ▼
┌─────────────────────┐
│  console/kernel.ts  │  parsea argv, resuelve comando, mide tiempo
└──────────┬──────────┘
           ▼
┌─────────────────────┐
│ console/registry.ts │  importa console/commands/*.ts
└──────────┬──────────┘
           ▼
┌─────────────────────┐
│  comando.run(ctx)   │  lógica del comando
└──────────┬──────────┘
           ▼
   exit code 0 | ≠0
```

### Detalle por capa

| Capa       | Archivo               | Responsabilidad                                                      |
| ---------- | --------------------- | -------------------------------------------------------------------- |
| Entrypoint | `console/index.ts`    | Carga `.env`, llama al kernel, hace `process.exit(code)`             |
| Kernel     | `console/kernel.ts`   | `list` / `help` / `-V`, autodescubrimiento, sugerencias, timing      |
| Parser     | `console/parser.ts`   | `--flag`, `--flag=valor`, `-f valor`, `--no-flag`, `--`              |
| Registry   | `console/registry.ts` | Carga dinámica de `commands/*.ts`                                    |
| Runner     | `console/runner.ts`   | Subprocesos (`tsx` / binarios) para scripts que hacen `process.exit` |
| CLI UI     | `console/cli.ts`      | Colores, símbolos, tablas de ayuda                                   |
| Tipos      | `console/types.ts`    | `defineCommand()`, `CommandContext`, opciones                        |

### Por qué algunos comandos usan subproceso

Los seeders (`seed-database.ts`, `seed-production.ts`, `truncate-for-deploy.ts`) ejecutan `main()` al importarse y llaman `process.exit`. Si el kernel los **importara**, matarían el proceso de la consola.

Por eso `db:seed`, `db:seed:prod` y `deploy:seed` delegan en `runTsx()` (spawn de `tsx <script>` con `stdio: inherit`).

`db:migrate:deploy` no es un seeder: delega en `runBin()` (spawn del binario `prisma`), porque `prisma migrate deploy` es un CLI y no un script con `main()`.

Los comandos “puros” (p. ej. `make:command`) corren **dentro** del mismo proceso Node.

---

## Uso diario

### Sintaxis

```bash
pnpm console <comando> [argumentos…] [opciones…]
```

### Opciones globales

| Opción                                        | Descripción                  |
| --------------------------------------------- | ---------------------------- |
| _(sin argumentos)_ / `list` / `-h` / `--help` | Lista comandos               |
| `help <comando>`                              | Ayuda de un comando concreto |
| `-V` / `--version`                            | Versión de la consola        |

### Opciones de comando

Definidas por cada comando. Formatos soportados:

```bash
pnpm console make:command demo:hello --force
pnpm console make:command demo:hello -f
pnpm console make:command demo:hello --force=true
# Tras `--`, el resto son argumentos posicionales literales
pnpm console mi:cmd -- --archivo-con-guiones
```

### Contexto que recibe cada comando

```ts
{
  name: string;                              // nombre invocado
  args: string[];                            // posicionales
  options: Record<string, string | boolean>; // flags parseados
}
```

Códigos de salida:

- `0` — éxito
- `≠ 0` — error (el kernel imprime el fallo y el tiempo)

---

## Comandos incluidos

### Base de datos

| Comando              | Descripción                                              | Equivalente legacy         |
| -------------------- | -------------------------------------------------------- | ------------------------- |
| `db:seed`            | Seed de desarrollo (`prisma/seed-database.ts`)           | `pnpm db:seed`            |
| `db:seed:prod`       | Seed de producción (`prisma/seed-production.ts`)        | `pnpm db:seed:prod`       |
| `db:migrate:deploy`  | Aplica migraciones pendientes (no interactivo)           | `pnpm db:migrate:deploy`  |

> **El esquema vive en `prisma/schema.prisma` y en `prisma/migrations/`.** Antes existía un parche `db:ensure-schema` que aplicaba columnas sueltas por SQL crudo; quedó obsoleto el 2026-12-11 al consolidarse esos cambios en la migración `20261211000000_align_schema_pendientes`. Para alinear la base de datos con el schema, usa `db:migrate:deploy` (`prisma migrate deploy`), no SQL manual.

### Proveedores

| Comando                 | Descripción                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------- |
| `proveedores:sync`      | Sincroniza catálogo (SISU, KIAI, FIRMAPLUS, FLASKPDF, SMTP, …) desde `.env.proveedores` |
| `proveedores:sync-kiai` | Alias de `proveedores:sync`                                                             |

Requiere `www/.env.proveedores` (plantilla: `.env.proveedores.example`). Carga `.env` + override de `.env.proveedores`. Crea una fila por `(codigo, ambiente)`; **solo una activa por codigo** (según `*_ENV`). **FIRMAPLUS** nunca activo, pero el cliente lee BD con `allowInactive`. Runtime: SISU/KIAI/FlaskPDF/SMTP/SFTP → fila activa; FIRMAPLUS → BD (aunque inactivo).

```bash
cp .env.proveedores.example .env.proveedores   # si aún no existe
pnpm console proveedores:sync
```

### Deploy

| Comando               | Descripción                                                                |
| --------------------- | -------------------------------------------------------------------------- |
| `deploy:seed --force` | Truncate de tablas + seed de producción (parametrización + seeds privados) |

Requiere `--force` / `-f` porque vacía datos. Flujo:

1. Comprueba que exista `.env.proveedores` (credenciales del catálogo de APIs)
2. Ejecuta `prisma migrate deploy` (garantiza que el esquema exista y coincida con `schema.prisma`)
3. Ejecuta `truncate-for-deploy.ts` (`TRUNCATE` con `FOREIGN_KEY_CHECKS=0`)
4. Ejecuta `prisma/seed-production.ts` (parametrización + usuarios; APIs desde env)

```bash
pnpm console deploy:seed --force
```

Variables útiles: `SEED_DEFAULT_PASSWORD`, `SEED_ADMIN_PASSWORD`, `SEED_FORCE_PASSWORD`, `DATABASE_ENV`.

### Generadores

| Comando                 | Descripción                               |
| ----------------------- | ----------------------------------------- |
| `make:command <nombre>` | Crea `console/commands/<nombre-kebab>.ts` |

Opciones de `make:command`:

| Flag      | Short | Descripción                         |
| --------- | ----- | ----------------------------------- |
| `--force` | `-f`  | Sobrescribe si el archivo ya existe |

---

## Crear un comando nuevo

### 1. Generar el esqueleto

```bash
pnpm console make:command reportes:limpiar
```

Crea `console/commands/reportes-limpiar.ts` con un `defineCommand` listo para editar.

### 2. Implementar

```ts
import { out } from "../cli";
import { defineCommand } from "../types";

export default defineCommand({
  name: "reportes:limpiar",
  group: "Mantenimiento",
  description: "Elimina reportes temporales antiguos",
  usage: "reportes:limpiar [--days <n>]",
  options: [
    {
      flag: "days",
      short: "d",
      description: "Días de retención",
      value: true,
      default: "30"
    }
  ],
  async run({ options }) {
    const days = Number(options.days ?? 30);
    out.info(`Limpiando reportes con más de ${days} días…`);
    // … lógica …
    return 0;
  }
});
```

### 3. Ejecutar

```bash
pnpm console reportes:limpiar
pnpm console reportes:limpiar --days 7
pnpm console help reportes:limpiar
```

No hace falta registrar el comando a mano: el registry lo descubre al arrancar.

### Si el comando debe lanzar un script TS existente

Usa `runTsx` (como los `db:*`):

```ts
import { out } from "../cli";
import { ROOT } from "../paths";
import { runTsx } from "../runner";
import { defineCommand } from "../types";

export default defineCommand({
  name: "mi:script",
  group: "Utilidades",
  description: "Ejecuta un script TS",
  async run() {
    out.info("Lanzando script…");
    return await runTsx({
      cwd: ROOT,
      script: "ruta/relativa/al/script.ts"
    });
  }
});
```

---

## Estructura del código

```
www/
├── console/
│   ├── index.ts              # Entrypoint (dotenv + kernel)
│   ├── kernel.ts             # Orquestación
│   ├── parser.ts             # Args / flags
│   ├── registry.ts           # Autoload de commands/
│   ├── runner.ts             # spawn tsx / binarios
│   ├── cli.ts                # Salida coloreada
│   ├── paths.ts              # ROOT, COMMANDS_DIR
│   ├── types.ts              # defineCommand
│   └── commands/
│       ├── db-seed.ts
│       ├── db-seed-prod.ts
│       ├── db-migrate-deploy.ts
│       ├── deploy-seed.ts
│       ├── proveedores-sync.ts
│       ├── proveedores-sync-kiai.ts
│       └── make-command.ts
└── package.json              # "console": "tsx console/index.ts"
```

Archivos ignorados por el registry:

- Empiezan por `_`
- Terminan en `.template.ts`

---

## Convenciones

1. **Nombre del comando** con namespace estilo Artisan: `grupo:accion` (`db:seed`, `make:command`).
2. **Archivo** en kebab-case derivado del nombre: `db:seed` → `db-seed.ts`.
3. **Export default** de `defineCommand({ … })`.
4. **`group`** para agrupar en el listado (`Base de datos`, `Generadores`, etc.).
5. **`run` debe devolver** `0` / `void` en éxito, o un código `≠ 0` en fallo; también puede lanzar excepción (el kernel la captura).
6. Preferir **`out.info` / `out.success` / `out.error`** en lugar de `console.log` crudo.
7. No importar seeders que hacen `process.exit` en el mismo proceso; usar **`runTsx`**.

---

## Variables de entorno

`console/index.ts` carga `.env` con `dotenv/config` antes de ejecutar comandos.

| Variable              | Uso                                           |
| --------------------- | --------------------------------------------- |
| `.env` / `DATABASE_*` | Las mismas que usa Prisma / `lib/prisma.ts`   |
| `NO_COLOR`            | Desactiva colores ANSI                        |
| `CONSOLE_DEBUG=1`     | Imprime stack trace si un comando lanza error |

Los comandos `db:*` heredan el entorno del proceso (incluido `DATABASE_ENV`).

---

## Relación con scripts de package.json

| Script npm               | Console                        |
| ------------------------ | ------------------------------ |
| `pnpm db:seed`           | `pnpm console db:seed`         |
| `pnpm db:seed:prod`      | `pnpm console db:seed:prod`    |
| `pnpm db:migrate:deploy` | `pnpm console db:migrate:deploy` |

Los scripts de `package.json` se mantienen por compatibilidad. **La vía recomendada** para operación y nuevos flujos de mantenimiento es `pnpm console`.

---

## Solución de problemas

| Síntoma                                  | Causa probable                                     | Qué hacer                                                   |
| ---------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------- |
| `Comando desconocido`                    | Nombre mal escrito o archivo no exporta `default`  | `pnpm console list`; revisar `export default defineCommand` |
| El seed “mata” la consola si lo importas | El seeder llama `process.exit`                     | Usar `runTsx`, no `import` del seeder                       |
| Fallo de DB en `db:seed`                 | `.env` / `DATABASE_ENV` incorrectos                | Revisar `.env` y `lib/prisma.ts`                            |
| No aparece un comando nuevo              | Nombre de archivo inválido (`_…` o `.template.ts`) | Renombrar y volver a listar                                 |
| Colores raros en CI                      | TTY / `NO_COLOR`                                   | Exportar `NO_COLOR=1` si hace falta                         |

---

## Ejemplo de sesión

```bash
$ pnpm console
Comfaca Créditos — Console
versión 1.0.0 · node v…

Uso:
  pnpm console <comando> [argumentos] [opciones]

Comandos disponibles:

Base de datos
  db:migrate:deploy  Aplica las migraciones pendientes…
  db:seed:prod       Ejecuta el seed de producción…
  db:seed            Ejecuta el seed de desarrollo…

Generadores
  make:command       Crea un nuevo comando en console/commands
```

```bash
$ pnpm console make:command cache:clear
✔ Comando creado: console/commands/cache-clear.ts
Invócalo con: pnpm console cache:clear
```
