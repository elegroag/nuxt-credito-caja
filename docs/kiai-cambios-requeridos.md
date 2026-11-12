# KIAI — Cambios requeridos según la documentación oficial

Checklist de los cambios que requiere la integración con KIAI para ajustarse a la documentación oficial (`https://firmas.kiai.co/documentacion`, consultada el 2026-09-29; resumida en [kiai.md](./kiai.md)).

- Diagnóstico hecho el 2026-09-29 sobre la rama `release/v01`.
- Ningún punto está implementado todavía. Marcar `[x]` al terminar y anotar el commit.
- Las rutas son relativas a `www/`.

## Niveles de riesgo

| Nivel | Criterio |
|---|---|
| Alto | Bloquea la salida a producción o deja sin firmar o sin evidencia documentos que debían firmarse. |
| Medio | Hace fallar el envío en casos concretos, deja estados desincronizados o esconde la causa de un error. |
| Bajo | Deuda técnica o mejora opcional; no afecta el flujo actual. |
| Bloqueado | Depende de una respuesta de KIAI. |

## Resumen

| ID | Cambio | Riesgo | Tipo |
|---|---|---|---|
| K-01 | Confirmar y configurar las URLs de producción | Alto | Configuración (bloqueado por KIAI) |
| K-02 | Descargar y guardar el documento firmado y el certificado de auditoría ✅ | Alto | Funcionalidad nueva |
| K-03 | Enviar los anexos en el mismo proceso (`documents`) | Alto | Funcionalidad nueva |
| K-04 | Corregir los códigos `identificationTypeCode` | Medio | Corrección |
| K-05 | Validar que el correo sea único entre firmantes | Medio | Validación |
| K-06 | Sincronizar el estado cuando la cancelación responde "estado final" | Medio | Corrección |
| K-07 | Leer el arreglo `errors` en `toKiaiError` | Medio | Corrección |
| K-08 | Definir a qué estado pasa la solicitud con `DECLINED` | Medio | Decisión de negocio |
| K-09 | Ajustar la vigencia por defecto del token a 1 hora | Bajo | Limpieza |
| K-10 | Reintentos con backoff ante 429 y 5xx | Bajo | Robustez |
| K-11 | No duplicar el nombre como apellido | Bajo | Corrección menor |
| K-12 | Completar los tipos TypeScript del detalle del proceso | Bajo | Tipado |
| K-13 | Recibir webhooks en lugar de (o además de) la consulta periódica | Bajo | Mejora opcional (parcialmente bloqueado) |
| K-14 | Configurar recordatorios automáticos | Bajo | Mejora opcional |

Orden sugerido: K-01 (pedir a KIAI ya, porque tarda) → K-04, K-05, K-07 (cambios pequeños y de bajo impacto) → K-08 (decisión) → K-06 → K-02 → K-03 → bajos.

---

## Riesgo alto

### - [ ] K-01 · Confirmar y configurar las URLs de producción

- **Dónde:** `server/services/api-kiai.ts` (`KIAI_AUTH_URL.pro`, líneas 101-104); `.env` (`api_url_pro`).
- **Problema:** la documentación oficial solo muestra el entorno demo. La URL de autenticación de producción está fija como `https://usuarios.kiai.co` sin confirmar, y la de firmas depende del `.env`. Si alguna es incorrecta, no se puede crear ningún proceso en producción.
- **Recomendada:** pedir a KIAI por escrito las URLs de GU y Firmas de producción, la especificación OpenAPI de producción (no es pública) y las credenciales. Luego mover la URL de GU a la configuración (`runtimeConfig`/`.env`) en lugar de dejarla fija en el código.
- **Alternativa:** mantener la URL fija y solo corregirla cuando KIAI confirme. Es menos flexible: cualquier cambio exige un nuevo despliegue.
- **Verificación:** con credenciales de producción, obtener un token y llamar `GET {API_BASE}/api/BuildInfo`.

### - [x] K-02 · Descargar y guardar el documento firmado y el certificado de auditoría

> **Implementado el 2026-09-29 (sin commit):** columnas `documento_firmado_ruta`, `auditoria_ruta` y `documentos_descargados_en` en `procesos_firma` (migración `20260929180000_procesos_firma_documentos`). La descarga la hace el worker con `server/services/firma/documentos-firmados.service.ts` y los PDF quedan en `storage/firmados/<solicitud>/<uuid>.pdf`. Se descargan con `GET /api/admin/solicitudes/:id/procesos-firma/:procesoId/descargar?tipo=firmado|auditoria`, con botones en `admin/firmas/historial/[id]`. Falta la prueba de punta a punta con un proceso real completado en el entorno demo.

- **Dónde:** `server/nohup/app.ts` (`sincronizarProceso`, líneas 52-98); `server/services/api-kiai.ts` (no existen métodos de descarga).
- **Problema:** cuando KIAI reporta `COMPLETED`, la solicitud pasa a `FIRMADO`, pero no se descargan `/document/signed` ni `/audit-trail-pdf`. La evidencia legal de la firma solo existe en KIAI.
- **Recomendada:**
  1. Agregar `descargarDocumentoFirmado(id)` y `descargarAuditoria(id)` a `api-kiai.ts` (respuesta `{ fileName, base64String, mimeType }`).
  2. Cuando el worker detecte `COMPLETED`, descargar ambos PDF, guardarlos en `storage/` con nombre UUID y registrar la ruta en BD (tabla nueva o columnas en `procesos_firma`, con migración SQL aplicada con `prisma db execute`).
  3. Si la descarga falla, dejar la solicitud en `FIRMADO` y reintentar la descarga en ciclos siguientes (marca "pendiente de descarga").
  4. Exponer la descarga en la vista de administración.
- **Alternativa:** descargar bajo demanda desde KIAI cada vez que el administrador lo pida, sin guardar copia. Es más simple, pero depende de la disponibilidad de KIAI y de que conserve los documentos.
- **Verificación:** completar un proceso en demo y comprobar que los dos PDF quedan en `storage/` y se pueden descargar.

### - [ ] K-03 · Enviar los anexos en el mismo proceso (`documents`)

- **Dónde:** `server/services/firma/kiai-firmado.mapper.ts` (`construirProcesoKiai`, líneas 72-89); `server/services/admin/proceso-firmado-adm.service.ts` (`iniciarFirmado`, líneas 120-125); `server/services/api-kiai.ts` (`KiaiCreateProcessRequest`, líneas 40-55).
- **Problema:** `firmar_anexos` se cargan, pero el proceso solo envía `base64Document` con la solicitud. El pagaré, la carta de instrucciones y los demás oficios no se firman.
- **Recomendada:**
  1. Cuando haya anexos activos, usar `documents: [{ fileName, base64String }]` con la solicitud en primer lugar y los anexos ordenados por `orden`. Sin anexos, seguir con `base64Document`. Los dos campos son excluyentes.
  2. Hacer `base64Document` opcional en el tipo y agregar `documents`.
  3. Validar antes de enviar que ningún PDF supere 50 MB. Revisar también el límite de nginx (`client_max_body_size 10m`), que afecta la carga de anexos pero no el envío a KIAI.
  4. Si más adelante se usan `fieldPlacements`, contar las páginas sobre el PDF fusionado (ver kiai.md, sección 9).
- **Alternativa:** un proceso de KIAI por cada documento. Da más control por documento, pero multiplica invitaciones y OTP para el firmante y complica el seguimiento del estado de la solicitud.
- **Verificación:** enviar en demo una solicitud con dos anexos y confirmar que el firmante ve un solo PDF con todas las páginas, y que el documento firmado lo incluye todo.

---

## Riesgo medio

### - [ ] K-04 · Corregir los códigos `identificationTypeCode`

- **Dónde:** `server/services/firma/kiai-firmado.mapper.ts` (`TIPO_DOCUMENTO_KIAI`, líneas 16-24); `tests/unit/server/services/kiai-firmado.mapper.spec.ts`.
- **Problema:** se envía `PA` (el código oficial es `PASSPORT`) y también `PEP` y `PPT`, que KIAI no documenta (códigos válidos: `CC`, `CE`, `NIT`, `TI`, `PASSPORT`, `DNI`). Un código inválido puede hacer que KIAI rechace la creación del proceso.
- **Recomendada:** cambiar `6: "PA"` por `6: "PASSPORT"` y quitar `PEP` y `PPT`. El campo es opcional, así que esos firmantes se envían sin tipo pero con `identificationNumber`. Si SISU tiene código para TI, agregarlo. Actualizar el test.
- **Alternativa:** preguntar a KIAI si acepta PEP y PPT antes de quitarlos. Mientras tanto, el riesgo de rechazo sigue.
- **Verificación:** tests unitarios del mapper; crear en demo un proceso con un firmante con pasaporte.

### - [ ] K-05 · Validar que el correo sea único entre firmantes

- **Dónde:** `server/api/admin/solicitudes/[id]/firmantes.put.ts` (líneas 15-19 y 56-71); `server/services/admin/proceso-firmado-adm.service.ts` (`iniciarFirmado`, líneas 92-99).
- **Problema:** KIAI exige que el correo sea único dentro del proceso. Hoy se puede guardar el mismo correo en dos firmantes (por ejemplo, titular y codeudor de la misma familia) y el error solo aparece como 400 de KIAI al enviar a firma.
- **Recomendada:** validar en los dos puntos, comparando en minúsculas y sin espacios: al editar el firmante (409 con mensaje claro) y antes de crear el proceso (mensaje con los correos repetidos). Mostrar el error en `GestionFirmantes.vue`.
- **Alternativa:** validar solo en `iniciarFirmado`. Es un cambio más pequeño, pero el administrador descubre el problema tarde.
- **Verificación:** intentar guardar dos firmantes con el mismo correo y enviar a firma con correos repetidos.

### - [ ] K-06 · Sincronizar el estado cuando la cancelación responde "estado final"

- **Dónde:** `server/services/admin/proceso-firmado-adm.service.ts` (`cancelarFirmado`, líneas 225-274); `server/api/admin/solicitudes/[id]/cancelar-firmado.post.ts`.
- **Problema:** la validación de estado final usa el estado local. Si KIAI ya completó, rechazó o venció el proceso y el worker aún no lo sincronizó, `POST /cancel` responde 400 ("El proceso ya está en un estado final y no puede cancelarse."). El administrador ve un error y la solicitud queda desactualizada.
- **Recomendada:** si la cancelación responde 400, consultar el detalle del proceso, actualizar `procesos_firma` y la solicitud con `mapEstadoSolicitud` (misma lógica que el worker, idealmente extraída a una función compartida) e informar al administrador el estado real.
- **Alternativa:** consultar siempre el detalle antes de cancelar. Evita el 400, pero agrega una llamada a KIAI en cada cancelación.
- **Verificación:** test unitario del servicio simulando 400 en la cancelación y `COMPLETED` en la consulta.

### - [ ] K-07 · Leer el arreglo `errors` en `toKiaiError`

- **Dónde:** `server/services/api-kiai.ts` (`KiaiFetchError` líneas 92-98, `toKiaiError` líneas 149-156); `tests/unit/server/services/api-kiai.service.spec.ts`.
- **Problema:** KIAI responde las validaciones con `{ "errors": [ ... ] }`. `toKiaiError` solo lee `message`, `error_description` y `error`, así que el administrador ve "HTTP 400 Bad Request" sin la causa.
- **Recomendada:** si `data.errors` es un arreglo, unir sus mensajes con `"; "`, y si viene `data.code` (p. ej. `CONCURRENCY_CONFLICT`), incluirlo. Mantener el orden actual de respaldo. Agregar un test.
- **Alternativa:** registrar el body completo en el log sin cambiar el mensaje visible. Ayuda al diagnóstico técnico, pero no al administrador.
- **Verificación:** test unitario con respuestas `{ errors: [...] }` y `{ code, message }`.

### - [ ] K-08 · Definir a qué estado pasa la solicitud con `DECLINED` (decisión de negocio)

- **Dónde:** `server/services/firma/kiai-firmado.mapper.ts` (`mapEstadoSolicitud`, líneas 141-156); `server/nohup/README.md`; test del mapper.
- **Problema:** según la documentación, `DECLINED` significa que un firmante rechazó y el proceso se detuvo. Hoy la solicitud pasa a `RECHAZADA`, mientras que `CANCELLED` y `EXPIRED` la devuelven a `APROBADA` para poder reenviarla. Un rechazo puede deberse a un error corregible (datos mal escritos, documento equivocado) o a que el afiliado desiste del crédito.
- **Opción 1 — mantener `RECHAZADA`:** el rechazo de un firmante cierra la solicitud. No requiere cambios de código; solo documentar la regla.
- **Opción 2 — volver a `APROBADA`:** el asesor corrige y reenvía a firma. El motivo (`declineReason`) queda en el timeline. Requiere cambiar el mapper, su test y el README del worker.
- **Pendiente:** decisión del área de negocio. Mientras tanto se mantiene el comportamiento actual (Opción 1).

---

## Riesgo bajo

### - [ ] K-09 · Ajustar la vigencia por defecto del token a 1 hora

- **Dónde:** `server/services/api-kiai.ts` (líneas 106-107).
- **Problema:** el comentario dice que la vigencia no está confirmada y el valor por defecto es 15 minutos. La documentación confirma 1 hora (`expires_in: 3600`). Como el código ya usa `expires_in` cuando viene, el impacto es mínimo.
- **Recomendada:** cambiar `DEFAULT_TOKEN_TTL_S` a `3600` y actualizar el comentario.
- **Alternativa:** dejar 15 minutos como valor conservador y solo corregir el comentario.

### - [ ] K-10 · Reintentos con backoff ante 429 y 5xx

- **Dónde:** `server/services/api-kiai.ts` (`request`, líneas 232-261); `server/nohup/app.ts` (bucle de `procesarSolicitudesPendientes`, líneas 143-173).
- **Problema:** la documentación indica que el 429 viene del CloudFront/WAF y recomienda backoff exponencial; 500 y 503 también son reintentables. Hoy solo se reintenta el 401. En el worker, un 429 hace fallar el resto de consultas del ciclo.
- **Recomendada:** en `request`, reintentar hasta 3 veces con backoff exponencial (p. ej. 1 s, 2 s, 4 s) solo para `GET` ante 429, 500 y 503. No reintentar automáticamente `POST /create` para no duplicar procesos. En el worker, detener el ciclo ante un 429 persistente.
- **Alternativa:** solo agregar una pausa corta entre consultas del worker. Es más simple, pero no cubre los errores 5xx.

### - [ ] K-11 · No duplicar el nombre como apellido

- **Dónde:** `server/services/firma/kiai-firmado.mapper.ts` (`dividirNombre`, línea 30); `server/services/api-kiai.ts` (`KiaiSigner.lastName`, línea 31).
- **Problema:** con un nombre de una sola palabra se envía como `firstName` y `lastName` ("Ana Ana" en el correo de KIAI). La documentación indica que `lastName` es opcional.
- **Recomendada:** devolver `lastName` vacío y no enviarlo si está vacío. Hacer `lastName` opcional en el tipo. Actualizar el test.
- **Alternativa:** mantener el comportamiento actual; es solo cosmético.

### - [ ] K-12 · Completar los tipos TypeScript del detalle del proceso

- **Dónde:** `server/services/api-kiai.ts` (`KiaiProcess`, `KiaiProcessSigner`, `KiaiProcessDetail`, líneas 57-81).
- **Problema:** faltan campos documentados: `signatoryType`, `notificationsSent`, `lastNotificationAt`, `hashOriginal`, `hashSigned`, `hashAlgorithm`, `hasDocument`, `documentFileName`, `reminderSettings`, `auditTrail`, `reminderHistory`. El estado del firmante es `string` en vez de una unión.
- **Recomendada:** agregarlos como opcionales, sobre todo si se implementa K-02 (hashes) o se muestra la auditoría en la UI.
- **Alternativa:** agregarlos solo cuando se usen.

### - [ ] K-13 · Recibir webhooks (mejora opcional)

- **Dónde:** nuevo endpoint en `server/api/`; `construirProcesoKiai` (`callbackUrl`, `callbackSecret`).
- **Problema:** el estado se obtiene consultando KIAI cada 5 minutos. Los webhooks darían el cambio casi inmediato, pero la documentación tiene dos formatos de payload distintos y no documenta reintentos.
- **Recomendada:** mantener la consulta periódica como fuente de verdad. Si se implementan webhooks, usarlos solo como disparador para consultar el detalle de inmediato, verificar `X-Kiai-Signature` con `timingSafeEqual` sobre el body crudo y responder siempre `2xx`. Hacerlo solo después de que KIAI aclare el formato (ver K-01 y la sección de bloqueados).
- **Alternativa:** no implementar webhooks y, si hace falta más rapidez, reducir el intervalo del worker.

### - [ ] K-14 · Configurar recordatorios automáticos (mejora opcional)

- **Dónde:** `construirProcesoKiai` (`reminderEnabled`, `reminderIntervalDays`).
- **Problema:** no se envía configuración de recordatorios, así que los firmantes solo reciben la invitación inicial durante los 7 días de plazo.
- **Recomendada:** enviar `reminderEnabled: true` y `reminderIntervalDays: 2`, previa aprobación del área de negocio.
- **Alternativa:** agregar en la UI un botón para enviar recordatorios manuales (`POST /{id}/reminders/send`).

---

## Bloqueados por respuesta de KIAI

Detalle en [kiai.md, sección 15.1](./kiai.md#151-pendientes-por-confirmar-con-kiai).

- [ ] URLs de GU y Firmas en producción, y especificación OpenAPI de producción (necesario para K-01).
- [ ] Formato real del payload del webhook y endpoint para pasar del UUID al ID del proceso (necesario para K-13).
- [ ] Política de reintentos del webhook y respuesta esperada (necesario para K-13).
- [ ] Formato de respuesta de `audit-trail-pdf` (necesario para K-02).
- [ ] Si aceptan PEP y PPT como `identificationTypeCode` (complementa K-04).
- [ ] Cómo asignar `signatoryType` al crear el proceso (no bloquea ningún cambio actual).
