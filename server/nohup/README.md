# Jobs de consulta KIAI

Procesos independientes de Nitro que sincronizan firmas de oficios y pagarés emitidos.

## Cómo esta solución reemplaza el cron del host

### Antes (modelo mental “crontab”)

En un servidor clásico se haría algo así:

```cron
*/5 * * * * cd /app && pnpm cron:firmas
*/5 * * * * cd /app && pnpm cron:pagares
```

Eso implica: Node/`tsx`/fuentes en el host, `.env` del host, y acceso a la misma BD y a `storage/`.

Con la imagen de producción de **`app`** eso **no es viable**: el contenedor Nitro solo tiene `.output` (sin `tsx` ni `server/nohup`). Un crontab en el host tampoco comparte de forma fiable el mismo runtime, red Docker (`mysql8`) y `storage/` montado en `/app/storage`.

### Ahora (contenedor = reloj + worker)

Compose levanta dos servicios de larga duración. Cada uno **sustituye una línea de crontab**:

| Rol de crontab (host)        | Sustituto Compose                                            |
| ---------------------------- | ------------------------------------------------------------ |
| `*/5 … pnpm cron:firmas`     | Servicio `firmas` → `docker-entrypoint.sh`                   |
| `*/5 … pnpm cron:pagares`    | Servicio `pagares` → `docker-entrypoint-pagares.sh`          |
| Programador del SO (`crond`) | Bucle `while true` + `sleep $INTERVAL` dentro del contenedor |
| Reinicio si el proceso muere | `restart: unless-stopped`                                    |
| Variables / secretos         | `.env.docker` + `environment` del servicio                   |
| Disco compartido con la app  | Mismo volume `./www/storage:/app/storage`                    |
| Red hacia MySQL / KIAI       | Misma red `wslnet` que `app`                                 |

Equivalencia conceptual:

```text
crontab cada 5 min
        │
        ▼
┌───────────────────────────────────────────────┐
│  Contenedor firmas / pagares (siempre vivo)   │
│                                               │
│   while true; do                              │
│     tsx …/app.ts   # un ciclo (= “el cron”) │
│     sleep 300      # intervalo configurable   │
│   done                                        │
└───────────────────────────────────────────────┘
```

El job en sí sigue siendo **one-shot** (`app.ts` / `pagares-app.ts` corren, sincronizan, descargan y salen). El entrypoint es quien aporta la periodicidad que antes daba `crond`.

### Qué NO hay que hacer en el servidor

```bash
# NO hace falta:
crontab -e
# ni entradas tipo:
# */5 * * * * cd … && pnpm cron:firmas
```

Si esos contenedores están en `docker compose ps` como `Up`, el “cron” ya está activo.

### Ventajas frente a crontab del host

1. **Mismo entorno que producción**: imagen `kiai-jobs`, mismas deps y Prisma generado.
2. **Mismos secretos** que `app` (`.env.docker`), sin duplicar rutas en el host.
3. **Mismo `storage/`** y DNS `mysql8` en `wslnet`.
4. **Supervisión Docker**: logs con `docker compose logs`, reinicio automático, rebuild con el stack.
5. **Intervalo por env** (`FIRMAS_INTERVAL_SECONDS` / `PAGARES_INTERVAL_SECONDS`), sin editar crontab.
6. **Credenciales KIAI desde BD** (`api_proveedor`), no desde `KIAI_*` del `.env`.

---

## Producción — cómo levantarlo

### Requisitos

1. Red `wslnet` y contenedor `mysql8` (igual que `app`).
2. `.env.docker` en la raíz del repo (ver `.env.docker.example`).
3. Migraciones aplicadas, incluida `20261209034049_pagares_documento_pdf`.
4. Directorios de storage en el **host**:

```bash
cd /ruta/al/repo/nuxt-creditos
mkdir -p www/storage/{documents,logs,uploads,temp,anexos,firmados,pagares}
# sudo chown -R 1000:1000 www/storage   # si hay EACCES (uid node=1000)
```

### Variables

```env
DATABASE_ENV=pro
DATABASE_URL_PRO=mysql://...@mysql8:3306/nuxt_creditos
KIAI_SIMULATION=false
FIRMAS_INTERVAL_SECONDS=300
PAGARES_INTERVAL_SECONDS=300
LOG_LEVEL=INFO
```

**Credenciales KIAI:** solo desde `api_proveedor` (`codigo=KIAI` activo: `host`,
`usuario`/`password`, `endpoint_token`). No se toman client_id/secret del `.env`.

**`KIAI_SIMULATION`:** flag de modo en `.env` / Compose (`false` en producción).

- `false` o ausente → llamadas reales a KIAI con credenciales del proveedor.
- `true` → mock local (sin llamar a KIAI); sirve para validar el interruptor de simulación.
  Sin proveedor activo o sin credenciales y con `KIAI_SIMULATION=false`, el ciclo falla.

### Arranque

```bash
docker compose up -d --build
```

| Servicio  | Contenedor              | Ciclo                                   | Intervalo                  |
| --------- | ----------------------- | --------------------------------------- | -------------------------- |
| `app`     | `nuxt-creditos`         | Nitro HTTP                              | —                          |
| `firmas`  | `nuxt-creditos-firmas`  | Sync oficios + PDF firmado y auditoría  | `FIRMAS_INTERVAL_SECONDS`  |
| `pagares` | `nuxt-creditos-pagares` | Sync pagarés + PDF → `storage/pagares/` | `PAGARES_INTERVAL_SECONDS` |

Imagen de jobs: `nuxt-creditos:kiai-jobs` (Dockerfile target `kiai-jobs`).

### Verificar que el “cron” por contenedor está activo

```bash
docker compose ps firmas pagares
docker compose logs -f firmas
docker compose logs -f pagares
```

Logs esperados:

- `[firmas] … inicio de ciclo` → `firmas: job de consulta KIAI finalizado` → `esperando Ns`
- `[pagares] … inicio de ciclo` → `pagares: job KIAI finalizado` → `esperando Ns`

Ciclo manual (sin esperar el sleep):

```bash
docker compose exec firmas ./node_modules/.bin/tsx --tsconfig tsconfig.firmas.json server/nohup/app.ts
docker compose exec pagares ./node_modules/.bin/tsx --tsconfig tsconfig.firmas.json server/nohup/pagares-app.ts
```

### Cambiar intervalo / parar jobs

```bash
# En .env.docker: FIRMAS_INTERVAL_SECONDS=120
docker compose up -d --force-recreate firmas pagares

docker compose stop firmas pagares
docker compose start firmas pagares
```

---

## Firmas (oficios) — un ciclo

1. Solicitudes `PENDIENTE_FIRMADO` con proceso KIAI real (`simulado = false`).
2. `GET /api/SignatureProcess/{id}` → sync + cierre de solicitud si aplica.
3. Descarga PDF firmado + auditoría → `storage/firmados/` (máx. 20/ciclo).

Dev local: `pnpm cron:firmas`

## Pagarés — un ciclo

1. Vigentes en `pagares_emitidos` (`EN_FIRMA`, `FIRMADO_EN_BLANCO`, `LLENADO`).
2. `GET /api/v1/pagares/{id}` → sync estado / `respuesta` / `ultima_consulta`.
3. Si hay PDF disponible y no está en disco → `storage/pagares/<solicitud>/<uuid>.pdf`.

`GET /api/admin/pagares/:id/pdf` usa PDF local si existe; si no, proxifica a KIAI.

Dev local: `pnpm cron:pagares`

---

## Arquitectura

```
Compose
  app      → Nitro (.output)
  firmas   → entrypoint.sh ──► while: app.ts         → sleep N
  pagares  → entrypoint-pagares.sh ──► while: pagares-app.ts → sleep N

app.ts
  ├─ worker consultar-firma → GET SignatureProcess
  ├─ sincronizarProcesoFirma()
  └─ documentosFirmadosService → storage/firmados/

pagares-app.ts
  ├─ sincronizarPagareEmitido()
  └─ documentosPagaresService → storage/pagares/
```

## Storage en host

```bash
mkdir -p www/storage/{documents,logs,uploads,temp,anexos,firmados,pagares}
```
