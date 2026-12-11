Tengo el análisis completo. Aquí está el informe.

---

# Análisis completo del proyecto

**`nuxt-creditos-pro`** — Nuxt 4 / Nitro + Prisma 7 (MariaDB) — 66.338 líneas en `app/` + `server/`, 131 endpoints, 72 páginas.

---

## 1. Salud de código (métricas medidas)

| Métrica                  | Valor                                           | Estado |
| ------------------------ | ----------------------------------------------- | ------ |
| Errores de typecheck     | **29 únicos** (38 con duplicados multi-archivo) | ⚠️     |
| Errores de lint          | **26** (8 auto-fixables)                        | ⚠️     |
| Tests                    | 225/232 pasan, **7 fallan** (3 archivos)        | ⚠️     |
| Build de producción      | ✅ 45.7s                                        | ✅     |
| Drift BD ↔ schema.prisma | ✅ cero (11/11 migraciones aplicadas)           | ✅     |

## 2. Errores de typecheck — agrupados por causa raíz

No son 29 problemas sueltos: son **8 familias**.

### 🔴 A. `TS2307` — 2 errores: dependencias transitivas no declaradas

```
app/lib/utils.ts(2,25): Cannot find module 'tailwind-merge'
lib/prisma.ts(4,33):   Cannot find module 'mariadb'
```

Ambos paquetes **existen** en `.pnpm/node_modules` (los arrastra `@nuxt/ui` y `@prisma/adapter-mariadb`), por eso el build funciona. Pero TypeScript no los resuelve porque no están en `package.json`. Riesgo real: una actualización de `pnpm` o un `dedupe` puede romper el build sin avisar. **Fix:** declararlos como dependencia directa.

### 🔴 B. `TS2339 full_name` — 2 errores: el tipo `User` no declara el campo

```
server/api/codeudores/index.post.ts(20,33)
server/api/codeudores/[id]/reenviar-codigo.post.ts(24,31)
```

`session.user.full_name` se usa, pero el tipo `User` de `shared/auth.d.ts` **no lo declara** (tiene `name`, no `full_name`). El campo existe en el schema Prisma (`users.full_name`) y en `shared/types/session.ts`, pero quedó fuera de la augmentación de `#auth-utils`. **Fix:** añadir `full_name?: string` a la interface.

### 🟡 C. `TS2339 .value` — 7 errores: `reactive()` vs `ref()` en Vue

```
app/pages/admin/api-proveedores/create.vue (7 ocurrencias)
```

Un `reactive({...})` tratado como `ref` (`.value`). El código funciona porque `reactive` devuelve un proxy, pero `.value` retorna `undefined` → **el formulario envía campos vacíos en silencio**. Esto no es cosmético: es un bug de datos. **Fix:** unificar en `ref()` + `.value`, o quitar los `.value`.

### 🟡 D. `TS2322` con enums literales — 3 errores: string → unión de literales

```
app/pages/admin/api-proveedores/[id].vue(614)         'string' → 'POST'|'GET'|...
app/pages/admin/reportes/index.vue(193)                'string|null' → estados
server/services/rbac.service.ts(165)                  'string' → secciones
```

Tipos más estrechos en el dominio que en el origen. Riesgo: valores no previstos pasan el typecheck.

### 🟡 E. `TS2322` con JSON de Prisma — 3 errores: `string[] | null`

```
server/services/rbac-admin.service.ts(396, 397, 426)
```

`required_roles`/`excluded_roles` son `Json?` y TypeScript no acepta `string[] | null` directamente. Requiere `Prisma.JsonNull` / cast explícito. **Relacionado con la migración de Prisma 7** que acabamos de hacer.

### 🟡 F. `TS2345 unknown` — 6 errores: `catch` sin tipar

```
server/services/api-kiai-pagares.ts (169, 199, 345) — 3 sitios, ×2 por multi-archivo
```

Mismo patrón duplicado 3 veces → candidato claro a helper común.

### 🟢 G. `TS2345`/`TS2339`/`TS1308` — 3 errores sueltos

- `solicitantes-reporte.service.ts(125,129)`: `string | null | undefined` → `string | undefined`
- `app/pages/firma/[token].vue(98)`: `Property 'error' does not exist on type '{}'`
- `sftp-client.service.ts(515)`: **`await` fuera de función async** → la función `resolvePath` devuelve una Promise que nadie espera. Bug real de async.

## 3. Errores de lint — 26 (8 auto-fixables)

| Regla                                     | #     | Gravedad                                                   |
| ----------------------------------------- | ----- | ---------------------------------------------------------- |
| `import/first`                            | 6     | 🟢 trivial                                                 |
| **`vue/no-mutating-props`**               | **5** | 🔴 **bug real** — `CodeudoresStep.vue` muta el prop `form` |
| `preserve-caught-error`                   | 4     | 🟡 pierde la causa original al re-lanzar                   |
| `no-useless-assignment`                   | 3     | 🟢                                                         |
| `import/no-duplicates`                    | 2     | 🟢 (en `console/commands/proveedores-sync-kiai.ts`)        |
| `@typescript-eslint/no-invalid-void-type` | 2     | 🟢 (en `console/types.ts`)                                 |
| `@typescript-eslint/no-unused-vars`       | 2     | 🟢                                                         |
| `nuxt/nuxt-config-keys-order`             | 1     | 🟢 (preexistente)                                          |
| `no-dupe-else-if`                         | 1     | 🟡                                                         |

**El hallazgo serio es `vue/no-mutating-props`**: mutar un prop rompe el flujo de datos de Vue en un solo sentido. Si el padre no observa esa propiedad, el cambio **no se refleja en la UI** — el usuario edita y no ve nada.

## 4. Tests — 7 fallos en 3 archivos, causa raíz identificada

| Archivo                           | Causa                                                   | Tipo                                                                                                          |
| --------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `sftp-client.service.spec.ts`     | **Transform failed** — no compila                       | El spec no carga (mismo `await` fuera de async del source)                                                    |
| `smtp-mailer.service.spec.ts` (3) | Depende de `MAIL_HOST`/`MAIL_PASSWORD` del entorno real | 🟡 Tests acoplados al entorno, no herméticos                                                                  |
| `useLogin.spec.ts` (4)            | Mock de `#imports` no cubre el captcha                  | `'Escriba el código de la imagen'` en vez de `'Credenciales inválidas'` — el mock de captcha no está alineado |

**Conclusión:** ninguno es una regresión de mis cambios. El de `smtp` es el más fácil de arreglar (inyectar config en vez de leer `process.env`).

## 5. Seguridad

| Hallazgo                                                          | Riesgo | Estado                                                                                                                                                                 |
| ----------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.env.docker` (raíz) con `Sys2020*`, session password, JWT secret | 🟡     | **No hay `.gitignore` en la raíz.** `www/.gitignore` protege `www/.env.docker` pero **no** el de la raíz. Hoy no hay repo git → riesgo preventivo, no activo.          |
| `users.seed.ts` con `password_hardcoded: "Admin123$."` ×10        | 🟡     | Seed de **demo** (usuarios de prueba), no producción. `seed-production.ts` usa `SEED_DEFAULT_PASSWORD` + `SEED_FORCE_PASSWORD`. Aceptable, pero conviene documentarlo. |
| `.env.docker.example` referenciado en 3 archivos                  | 🟢     | **No existe** → el flujo documentado `cp .env.docker.example .env.docker` falla                                                                                        |
| Sin `.gitignore` raíz                                             | 🟡     | Al iniciar git, `.env.docker` se versionaría                                                                                                                           |

## 6. Arquitectura

- **66.338 líneas** en `app/` + `server/`, 131 endpoints, 72 páginas — escala mediana-grande, bien organizada (`server/services/`, `app/composables/`, `server/api/`).
- **Archivos más grandes**: `admin/users/show/[id].vue` (974), `GestionFirmantes.vue` (804), `api-proveedores/[id].vue` (704). Candidatos a extracción de componentes.
- **Dependencias redundantes**: `@lucide/vue` + `@iconify-json/lucide` coexisten (el primero por imports directos, el segundo para `<Icon>`). Migrar uno al otro reduciría bundle.
- **`shared/types/`** con 34 archivos de tipos manuales — bien维护, aunque `session.ts` y `auth.d.ts` se solapan (causa raíz del error B).

## 7. Lo que quedó sólido en esta sesión

- ✅ **Esquema unificado**: una sola fuente de verdad (`schema.prisma` + `migrations/`), BD de producción con **cero drift**, 11/11 migraciones aplicadas
- ✅ **Deploy blindado**: `db:migrate:deploy` + `deploy:seed` en 3 pasos, documentado en `DEPLOY.md`
- ✅ **Config de Nuxt limpia**: alias de Prisma corregido, `runtimeConfig` sin código muerto, vars de BD unificadas
- ✅ **Prisma 7 compatible**: `Prisma` importado de la ruta generada, verificado con write real en BD

---

## Prioridad sugerida

**P0 — bugs reales:**

1. `vue/no-mutating-props` (5) — `CodeudoresStep.vue` muta props
2. `sftp-client.service.ts:515` — `await` fuera de async
3. `create.vue` `.value` (7) — formulario potencialmente vacío

**P1 — robustez del build:** 4. Declarar `tailwind-merge` y `mariadb` en `package.json` 5. `full_name` en la interface `User`

**P2 — higiene:** 6. `.gitignore` raíz + crear `.env.docker.example` 7. `eslint --fix` (8 errores de un plumazo) 8. Tests herméticos de SMTP

¿Quieres que proceda con alguna de estas? Te propongo agrupar por nivel:

- **A** — Solo P0 (los 3 bugs reales que afectan comportamiento de usuario)
- **B** — P0 + P1 (bugs + robustez del build, ~15 archivos)
- **C** — Todo (P0+P1+P2), incluyendo la suite de tests herméticos

Recomiendo **B**: cierra los bugs reales y elimina la fragilidad del build sin tocar la suite de tests, que es la parte más delicada por los mocks.
