# API de Firma Electrónica — KIAI

Documentación de referencia para integrar la firma electrónica de KIAI.

- **Fuente:** documentación oficial publicada en `https://firmas.kiai.co/documentacion` (entorno DEMO), consultada el 2026-09-29. Reemplaza la versión anterior, armada con la documentación entregada por KIAI.
- Los puntos que la fuente oficial no aclara, o en los que se contradice, están marcados con **⚠ Por confirmar con KIAI** y resumidos en [Pendientes](#15-pendientes).
- Solo se documenta en detalle lo que usa o podría usar esta integración. KIAI ofrece además firmas masivas, sobres, administración de usuarios, saldos y firma de PDF con certificado corporativo; ver la fuente oficial si se necesitan.

## Contenido

1. [Resumen](#1-resumen)
2. [Entornos y URLs base](#2-entornos-y-urls-base)
3. [Credenciales](#3-credenciales)
4. [Autenticación](#4-autenticación)
5. [Flujo rápido: de cero a proceso firmado](#5-flujo-rápido-de-cero-a-proceso-firmado)
6. [Procesos de firma: endpoints](#6-procesos-de-firma-endpoints)
7. [Detalle de endpoints](#7-detalle-de-endpoints)
8. [Referencia de campos](#8-referencia-de-campos)
9. [Proceso con varios documentos](#9-proceso-con-varios-documentos)
10. [Plantillas](#10-plantillas)
11. [Webhooks](#11-webhooks)
12. [Errores](#12-errores)
13. [Firma avanzada y flujo del firmante](#13-firma-avanzada-y-flujo-del-firmante)
14. [Convertir un PDF a Base64](#14-convertir-un-pdf-a-base64)
15. [Pendientes](#15-pendientes)

---

## 1. Resumen

- **Qué hace:** crea procesos de firma sobre uno o varios PDF, envía invitaciones a los firmantes (email, SMS o WhatsApp), verifica su identidad con OTP y devuelve el documento firmado con su certificado de auditoría.
- **Autenticación de integraciones:** OAuth2 `client_credentials` → token JWT de 1 hora en el header `Authorization: Bearer <access_token>`.
- **Scopes:** `firma.enviar` y `firma.consultar`.
- **Ciclo de vida de un proceso:** `DRAFT` → `IN_PROGRESS` → `COMPLETED`. Estados finales adicionales: `DECLINED`, `EXPIRED`, `CANCELLED`. Ver [7.8](#78-estados-del-proceso).
- **Seguimiento:** consultando el detalle del proceso o recibiendo [webhooks](#11-webhooks) en un `callbackUrl` propio.

---

## 2. Entornos y URLs base

KIAI separa dos servicios: **GU** (gestión de usuarios / autenticación) y **Firmas** (procesos de firma). El token se pide siempre a GU; el host de Firmas no emite tokens.

| Servicio      | Uso                          | URL demo                        | URL producción                                             |
| ------------- | ---------------------------- | ------------------------------- | ---------------------------------------------------------- |
| GU — Usuarios | Token OAuth2, login, refresh | `https://usuarios-demo.kiai.co` | ⚠ Por confirmar (probablemente `https://usuarios.kiai.co`) |
| Firmas        | Procesos de firma            | `https://firmas-demo.kiai.co`   | ⚠ Por confirmar                                            |

Herramientas del entorno demo:

| Recurso                                               | URL                                                                                |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Swagger UI — Firma API                                | `https://firmas-demo.kiai.co/swagger/index.html`                                   |
| Spec OpenAPI 3 (JSON, importable en Postman/Insomnia) | `https://firmas-demo.kiai.co/swagger/v1/swagger.json`                              |
| Versión del API (público, sin token)                  | `GET https://firmas-demo.kiai.co/api/BuildInfo` → `{ "version", "commit", "env" }` |

- En producción la especificación OpenAPI no es pública: hay que pedirla al contacto comercial.
- El Swagger de GU solo existe en el entorno Developer.

En los ejemplos de este documento:

```bash
GU_BASE="https://usuarios-demo.kiai.co"
API_BASE="https://firmas-demo.kiai.co"
```

---

## 3. Credenciales

Se crean en el portal de KIAI: **Mi Perfil → Integración API**, con los scopes `firma.enviar` y `firma.consultar`.

| Dato          | Descripción                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Client ID     | Identificador público de la integración (formato `kiai_live_...`).                                                                |
| Client secret | Secreto de la integración (formato `ksc_...`). **Solo se muestra al crearlo**; no se vuelve a mostrar. No versionar ni compartir. |

- Las llamadas con estas credenciales deben hacerse siempre desde el servidor, nunca desde el frontend.
- Las credenciales reales van en `www/.env`, nunca en este documento.

---

## 4. Autenticación

### 4.1 Token de integración — OAuth2 `client_credentials` (recomendado)

Una sola llamada, sin login previo.

```http
POST {GU_BASE}/api/oauth/token
Content-Type: application/json

{
  "grant_type": "client_credentials",
  "client_id": "kiai_live_xxxxxxxx",
  "client_secret": "ksc_xxxxxxxxxxxxxxxx"
}
```

También acepta `application/x-www-form-urlencoded`:

```text
grant_type=client_credentials&client_id=kiai_live_xxx&client_secret=ksc_xxx
```

Respuesta `200 OK`:

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "firma.enviar firma.consultar"
}
```

- El token dura **1 hora** (`expires_in: 3600`). Hay que pedir uno nuevo antes de que venza, o al recibir **401**.
- Uso en cada petición a Firmas: `Authorization: Bearer <access_token>`.
- Un **403** indica que el token no tiene el rol o scope necesario (roles en el portal: `Firmas.Viewer` solo lectura; `Firmas.Editor` crear, enviar y cancelar procesos; `Firmas.Admin` acceso completo).

### 4.2 Login de usuario (email y contraseña)

Alternativa para usuarios del portal; no se usa en esta integración.

```http
POST {GU_BASE}/api/kiai-app/auth/login
Content-Type: application/json

{
  "email": "usuario@empresa.com",
  "password": "MiContraseña123!"
}
```

- El token de GU dura **2 horas** (`expiresIn: 7200`) y la respuesta incluye un `refreshToken` de **7 días**.
- Renovación: `POST {GU_BASE}/api/kiai-app/auth/refresh-token` con `{ "refreshToken": "..." }`. Devuelve un token y un `refreshToken` nuevos; el anterior queda revocado.

---

## 5. Flujo rápido: de cero a proceso firmado

Tres llamadas: token → crear proceso (con el PDF en Base64) → (opcional) enviar.

### Paso 1 — Obtener el token

Ver [4.1](#41-token-de-integración--oauth2-client_credentials-recomendado).

### Paso 2 — Crear el proceso de firma

```http
POST {API_BASE}/api/SignatureProcess/create
Authorization: Bearer <access_token>
Content-Type: application/json

{
  "processName": "Contrato de servicios",
  "signatureMethod": "CLICK",
  "authenticationMethodCode": "OTP_EMAIL",
  "isSequential": false,
  "isSendByEmail": true,
  "deadlineDays": 7,
  "base64Document": "<PDF_EN_BASE64>",
  "documentFileName": "contrato.pdf",
  "signers": [
    {
      "firstName": "Ana",
      "lastName": "García",
      "email": "ana@empresa.com",
      "signingOrder": 1
    }
  ]
}
```

- Con `isSendByEmail: true` el proceso pasa directamente a `IN_PROGRESS` y se envían las invitaciones.
- Sin `isSendByEmail: true` el proceso queda en `DRAFT`.

### Paso 3 — (Opcional) Enviar un proceso en `DRAFT`

```http
POST {API_BASE}/api/SignatureProcess/{id}/send
Authorization: Bearer <access_token>
```

Listo: el firmante recibe el email con el enlace para firmar.

### Script cURL completo

Sustituir los `<…>` por los valores reales. Requiere `curl` y `jq`.

```bash
API_BASE="https://firmas-demo.kiai.co"
GU_BASE="https://usuarios-demo.kiai.co"
CLIENT_ID="<client_id>"          # Mi Perfil → Integración API
CLIENT_SECRET="<client_secret>"

# 1) Token OAuth2 client_credentials
ACCESS_TOKEN=$(curl -fsSL -X POST "$GU_BASE/api/oauth/token" \
  -H "Content-Type: application/json" \
  -d "{\"grant_type\":\"client_credentials\",\"client_id\":\"$CLIENT_ID\",\"client_secret\":\"$CLIENT_SECRET\"}" | jq -r '.access_token')

# 2) PDF local a Base64 (Linux/Git Bash: -w0; macOS: -i)
PDF_B64=$(base64 -w0 contrato.pdf 2>/dev/null || base64 -i contrato.pdf)

# 3) Crear el proceso (IN_PROGRESS: envía el email automáticamente)
curl -fsSL -X POST "$API_BASE/api/SignatureProcess/create" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d @- <<EOF
{
  "processName":              "Contrato de servicios",
  "signatureMethod":          "CLICK",
  "authenticationMethodCode": "OTP_EMAIL",
  "isSequential":             false,
  "isSendByEmail":            true,
  "deadlineDays":             7,
  "base64Document":           "$PDF_B64",
  "documentFileName":         "contrato.pdf",
  "signers": [
    { "firstName": "Ana", "lastName": "García", "email": "ana@empresa.com", "signingOrder": 1 }
  ]
}
EOF

# 4) Consultar el estado más tarde
curl -fsSL "$API_BASE/api/SignatureProcess/by-company" \
  -H "Authorization: Bearer $ACCESS_TOKEN" | jq '.[] | {id, processName, status}'
```

---

## 6. Procesos de firma: endpoints

Todas las rutas son relativas a `{API_BASE}` y requieren `Authorization: Bearer <access_token>`.

| Método | Ruta                                           | Descripción                                                                                                     | Detalle                                                   |
| ------ | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| GET    | `/api/SignatureProcess/by-company`             | Lista los procesos de la empresa autenticada.                                                                   | [7.1](#71-listar-procesos)                                |
| POST   | `/api/SignatureProcess/create`                 | Crea un proceso. El PDF va en el body (`base64Document` o `documents`) o viene de una plantilla (`templateId`). | [7.2](#72-crear-proceso)                                  |
| GET    | `/api/SignatureProcess/{id}`                   | Detalle completo: estado, firmantes, auditoría.                                                                 | [7.3](#73-consultar-detalle-del-proceso)                  |
| GET    | `/api/SignatureProcess/by-uuid/{uuid}`         | Igual que el anterior, usando el UUID público del proceso.                                                      | —                                                         |
| POST   | `/api/SignatureProcess/{id}/send`              | Activa un proceso en `DRAFT` y envía las invitaciones.                                                          | [7.4](#74-enviar-proceso-draft--in_progress)              |
| POST   | `/api/SignatureProcess/{id}/cancel`            | Cancela un proceso. No aplica si está en `COMPLETED`, `CANCELLED` o `EXPIRED`.                                  | [7.5](#75-cancelar-proceso)                               |
| POST   | `/api/SignatureProcess/{id}/reminders/send`    | Envía un recordatorio manual a los firmantes pendientes (además del automático).                                | —                                                         |
| PUT    | `/api/SignatureProcess/{id}/reminder-settings` | Configura los recordatorios automáticos.                                                                        | [7.6](#76-configurar-recordatorios-automáticos)           |
| GET    | `/api/SignatureProcess/{id}/document`          | Documento en Base64: el firmado si existe; si no, el original.                                                  | [7.7](#77-descargar-documento-y-certificado-de-auditoría) |
| GET    | `/api/SignatureProcess/{id}/document/original` | Solo el PDF original, sin firmas.                                                                               | [7.7](#77-descargar-documento-y-certificado-de-auditoría) |
| GET    | `/api/SignatureProcess/{id}/document/signed`   | Solo el PDF firmado (únicamente con `status = COMPLETED`).                                                      | [7.7](#77-descargar-documento-y-certificado-de-auditoría) |
| GET    | `/api/SignatureProcess/{id}/audit-trail-pdf`   | Certificado de auditoría completo como PDF en Base64.                                                           | [7.7](#77-descargar-documento-y-certificado-de-auditoría) |

---

## 7. Detalle de endpoints

### 7.1 Listar procesos

```http
GET {API_BASE}/api/SignatureProcess/by-company
Authorization: Bearer <access_token>
```

Parámetros opcionales (query string):

| Parámetro  | Descripción                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------- |
| `status`   | `DRAFT` \| `PENDING` \| `IN_PROGRESS` \| `COMPLETED` \| `DECLINED` \| `EXPIRED` \| `CANCELLED` |
| `search`   | Búsqueda por nombre del proceso.                                                               |
| `page`     | Número de página (default: 1).                                                                 |
| `pageSize` | Resultados por página (default: 20, máximo: 100).                                              |
| `dateFrom` | Fecha de creación desde (ISO 8601).                                                            |
| `dateTo`   | Fecha de creación hasta (ISO 8601).                                                            |

Respuesta `200 OK`:

```json
[
  {
    "id": "b3f9a1c2-d847-4e12-9f83-2a1b5c6d7e89",
    "processName": "Contrato de servicios Q2-2026",
    "status": "IN_PROGRESS",
    "signatureMethod": "CLICK",
    "signersCount": 2,
    "expiresAt": "2026-05-13T14:30:00Z",
    "createdAt": "2026-05-06T14:30:00Z"
  }
]
```

La respuesta es un arreglo plano, sin total ni indicador de más páginas (confirmado por la fuente oficial). Para recorrer todo, pedir páginas hasta recibir menos de `pageSize` elementos.

### 7.2 Crear proceso

Con `isSendByEmail: true` el proceso pasa a `IN_PROGRESS` y envía las invitaciones; con `false` queda en `DRAFT` hasta llamar a `/send`.

```http
POST {API_BASE}/api/SignatureProcess/create
Authorization: Bearer <access_token>
Content-Type: application/json

{
  "processName": "Contrato de servicios Q2-2026",
  "processDescription": "Contrato de prestación de servicios tecnológicos.",
  "signatureMethod": "CLICK",
  "authenticationMethodCode": "OTP_EMAIL",
  "isSequential": true,
  "deadlineDays": 7,
  "isSendByEmail": true,
  "messageEmail": "Por favor revisa y firma el documento adjunto.",
  "externalReference": "000003-2026-01",
  "base64Document": "JVBERi0xLjQgJeLjz9MKMSAwIG9iag...",
  "documentFileName": "contrato-q2-2026.pdf",
  "signers": [
    {
      "firstName": "Carlos",
      "lastName": "López",
      "email": "carlos@cliente.com",
      "phoneIndicative": "+57",
      "phoneNumber": "3001234567",
      "identificationTypeCode": "CC",
      "identificationNumber": "1012345678",
      "signingOrder": 1
    },
    {
      "firstName": "María",
      "lastName": "Torres",
      "email": "maria@cliente.com",
      "signingOrder": 2
    }
  ],
  "fieldPlacements": [
    {
      "signerEmail": "carlos@cliente.com",
      "fieldType": "SIGNATURE",
      "label": "Firma del cliente",
      "page": 3,
      "xPct": 12.5,
      "yPct": 78.3,
      "widthPx": 200,
      "heightPx": 60
    }
  ],
  "ccEmails": ["gerencia@empresa.com"],
  "reminderEnabled": true,
  "reminderIntervalDays": 2
}
```

Respuesta `201 Created`:

```json
{
  "id": "b3f9a1c2-d847-4e12-9f83-2a1b5c6d7e89",
  "processName": "Contrato de servicios Q2-2026",
  "processDescription": "Contrato de prestación de servicios tecnológicos.",
  "status": "IN_PROGRESS",
  "signatureMethod": "CLICK",
  "isSequential": true,
  "deadlineDays": 7,
  "expiresAt": "2026-05-13T14:30:00Z",
  "signersCount": 2,
  "templateId": null,
  "createdAt": "2026-05-06T14:30:00Z",
  "signers": [
    { "order": 1, "fullName": "Carlos López", "email": "carlos@cliente.com" },
    { "order": 2, "fullName": "María Torres", "email": "maria@cliente.com" }
  ]
}
```

Campos del body: ver [8.1](#81-body-de-creación-de-proceso), [8.2](#82-objeto-signer) y [8.3](#83-objeto-fieldplacement). Tamaño máximo del PDF: **50 MB** (si se supera, `413`).

### 7.3 Consultar detalle del proceso

```http
GET {API_BASE}/api/SignatureProcess/{id}
Authorization: Bearer <access_token>
```

Respuesta `200 OK`:

```json
{
  "id": "b3f9a1c2-d847-4e12-9f83-2a1b5c6d7e89",
  "processName": "Contrato de servicios Q2-2026",
  "status": "IN_PROGRESS",
  "signatureMethod": "CLICK",
  "isSequential": true,
  "deadlineDays": 7,
  "expiresAt": "2026-05-13T14:30:00Z",
  "completedAt": null,
  "hasDocument": true,
  "documentFileName": "contrato-q2-2026.pdf",
  "hashOriginal": "sha256:e3b0c44298fc1c149afb...",
  "hashSigned": null,
  "hashAlgorithm": "SHA256",
  "reminderSettings": {
    "enabled": true,
    "intervalDays": 2,
    "reminderMessage": null,
    "lastReminderAt": null,
    "nextReminderAt": "2026-05-08T14:30:00Z"
  },
  "signers": [
    {
      "id": "d4e5f6a7-b8c9-4d01-ef12-345678901abc",
      "firstName": "Carlos",
      "lastName": "López",
      "email": "carlos@cliente.com",
      "phoneNumber": "3001234567",
      "status": "SIGNED",
      "signingOrder": 1,
      "signatoryType": "SIGNER",
      "signedAt": "2026-05-06T16:20:00Z",
      "declinedAt": null,
      "declineReason": null,
      "notificationsSent": 1,
      "lastNotificationAt": "2026-05-06T14:30:00Z"
    },
    {
      "id": "e5f6a7b8-c9d0-4e12-f123-456789012bcd",
      "firstName": "María",
      "lastName": "Torres",
      "email": "maria@cliente.com",
      "phoneNumber": null,
      "status": "PENDING",
      "signingOrder": 2,
      "signatoryType": "SIGNER",
      "signedAt": null,
      "declinedAt": null,
      "declineReason": null,
      "notificationsSent": 0,
      "lastNotificationAt": null
    }
  ],
  "auditTrail": [
    {
      "eventCode": "PROCESS_CREATED",
      "eventLabel": "Proceso creado",
      "occurredAt": "2026-05-06T14:30:00Z",
      "actorEmail": "admin@empresa.com",
      "detail": null,
      "hash": null,
      "ipAddress": "190.24.120.45",
      "userAgent": "Mozilla/5.0..."
    },
    {
      "eventCode": "DOCUMENT_SIGNED",
      "eventLabel": "Documento firmado",
      "occurredAt": "2026-05-06T16:20:00Z",
      "actorEmail": "carlos@cliente.com",
      "detail": null,
      "hash": "e3b0c44298fc1c149afb4c8996fb92427ae41e4649b934ca495991b7852b855",
      "ipAddress": "181.55.42.10",
      "userAgent": "Mozilla/5.0..."
    }
  ],
  "reminderHistory": [],
  "createdAt": "2026-05-06T14:30:00Z"
}
```

- Estados del firmante vistos en los ejemplos: `SIGNED`, `PENDING`. Si rechaza, se llenan `declinedAt` y `declineReason`.
- Eventos de auditoría vistos: `PROCESS_CREATED`, `INVITATION_SENT`, `DOCUMENT_SIGNED`.
- `signatoryType`: ver [7.9](#79-tipos-de-firmante-signatorytype).

### 7.4 Enviar proceso (`DRAFT` → `IN_PROGRESS`)

```http
POST {API_BASE}/api/SignatureProcess/{id}/send
Authorization: Bearer <access_token>
```

Respuesta `200 OK`:

```json
{
  "message": "Proceso enviado. Los firmantes han sido notificados."
}
```

Enviar un proceso que ya fue enviado responde `409 Conflict`.

### 7.5 Cancelar proceso

```http
POST {API_BASE}/api/SignatureProcess/{id}/cancel
Authorization: Bearer <access_token>
```

Respuesta `200 OK`:

```json
{
  "message": "Proceso cancelado correctamente."
}
```

Error `400 Bad Request` si el proceso ya está en un estado final (`COMPLETED`, `CANCELLED`, `EXPIRED`):

```json
{
  "message": "El proceso ya está en un estado final y no puede cancelarse."
}
```

### 7.6 Configurar recordatorios automáticos

```http
PUT {API_BASE}/api/SignatureProcess/{id}/reminder-settings
Authorization: Bearer <access_token>
Content-Type: application/json

{
  "enabled": true,
  "intervalDays": 3,
  "reminderMessage": "Recuerda firmar el contrato antes del viernes."
}
```

Respuesta `200 OK`:

```json
{
  "enabled": true,
  "intervalDays": 3,
  "reminderMessage": "Recuerda firmar el contrato antes del viernes.",
  "lastReminderAt": null,
  "nextReminderAt": "2026-05-09T14:30:00Z"
}
```

### 7.7 Descargar documento y certificado de auditoría

```http
GET {API_BASE}/api/SignatureProcess/{id}/document
Authorization: Bearer <access_token>
```

Respuesta `200 OK`:

```json
{
  "fileName": "contrato-q2-2026_firmado.pdf",
  "base64String": "JVBERi0xLjQgJeLjz9MKMSAwIG9iag...",
  "mimeType": "application/pdf"
}
```

- `/document` devuelve el firmado si existe; si no, el original. `/document/original` y `/document/signed` devuelven solo uno de los dos.
- `/document/signed` solo funciona con `status = COMPLETED`; si no, `404` con `"Documento firmado no disponible para este proceso."`.
- `GET /api/SignatureProcess/{id}/audit-trail-pdf` devuelve el certificado de auditoría en Base64. ⚠ **Por confirmar con KIAI:** no hay ejemplo de respuesta; se asume el mismo formato `{ fileName, base64String, mimeType }`.
- En procesos con varios documentos, lo descargado es el PDF fusionado.

### 7.8 Estados del proceso

| Estado        | Significado                                     | ¿Final? |
| ------------- | ----------------------------------------------- | ------- |
| `DRAFT`       | Creado pero no enviado. Sin invitaciones.       | No      |
| `PENDING`     | Listo para enviar, en cola de procesamiento.    | No      |
| `IN_PROGRESS` | Invitaciones enviadas; esperando firmas.        | No      |
| `COMPLETED`   | Todos firmaron. Documento firmado disponible.   | Sí      |
| `DECLINED`    | Un firmante rechazó. Proceso detenido.          | Sí      |
| `EXPIRED`     | Venció el plazo `deadlineDays` sin completarse. | Sí      |
| `CANCELLED`   | Cancelado manualmente por el emisor.            | Sí      |

### 7.9 Tipos de firmante (`signatoryType`)

| Código           | Nombre              | ¿Firma? | Descripción                        |
| ---------------- | ------------------- | ------- | ---------------------------------- |
| `SIGNER`         | Firmante            | sí      | Firmante principal del documento.  |
| `REPRESENTATIVE` | Representante legal | sí      | Representante legal de la empresa. |
| `WITNESS`        | Testigo             | sí      | Testigo del proceso de firma.      |
| `APPROVER`       | Aprobador           | sí      | Aprobador del documento.           |
| `CC`             | Copia de cortesía   | no      | Recibe copia sin firmar.           |
| `REVIEWER`       | Revisor             | no      | Revisa el documento sin firmar.    |

⚠ **Por confirmar con KIAI:** `signatoryType` aparece en la respuesta del detalle, pero no en los campos de entrada del firmante; no está claro cómo asignarlo al crear el proceso.

---

## 8. Referencia de campos

### 8.1 Body de creación de proceso

`Req.`: **sí** = obligatorio · **no** = opcional · **cond.** = obligatorio según otros campos.

| Campo                          | Tipo    | Req.  | Descripción                                                                                                                                                                                                                                                          |
| ------------------------------ | ------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `processName`                  | string  | sí    | Nombre del proceso. Es el asunto del email de invitación y lo ve el firmante en el portal.                                                                                                                                                                           |
| `processDescription`           | string  | no    | Descripción opcional.                                                                                                                                                                                                                                                |
| `signatureMethod`              | enum    | sí    | `CLICK`: aceptación con clic (recomendado para integraciones). `ADVANCED`: firma digital criptográfica con certificado. `HANDWRITTEN`: firma en una posición específica del PDF (usa `fieldPlacements`). Para trazo manuscrito en canvas usar `isHandWritten: true`. |
| `authenticationMethodCode`     | enum    | no    | Verificación de identidad antes de firmar: `OTP_EMAIL` (default), `OTP_SMS`, `OTP_WHATSAPP`. SMS y WhatsApp requieren `phoneIndicative` + `phoneNumber` en el firmante.                                                                                              |
| `isSequential`                 | boolean | no    | `true`: los firmantes reciben la invitación en orden de `signingOrder` (el siguiente solo cuando el anterior firmó). `false`: todos a la vez. Default: `false`.                                                                                                      |
| `deadlineDays`                 | number  | no    | Días de plazo; al vencer pasa a `EXPIRED`. Default: 7. Mínimo 1, máximo 365.                                                                                                                                                                                         |
| `isSendByEmail`                | boolean | no    | `true`: pasa a `IN_PROGRESS` y envía invitaciones por email al crear. `false`: queda en `DRAFT`. Default: `false`.                                                                                                                                                   |
| `isSendByWhatsApp`             | boolean | no    | Enviar invitaciones por WhatsApp al crear. Default: `false`.                                                                                                                                                                                                         |
| `isSendBySms`                  | boolean | no    | Enviar invitaciones por SMS al crear. Requiere `phoneIndicative` + `phoneNumber` en cada firmante. Default: `false`.                                                                                                                                                 |
| `messageEmail`                 | string  | no    | Mensaje personalizado para los firmantes en el email y el portal.                                                                                                                                                                                                    |
| `externalReference`            | string  | no    | ID interno propio (p. ej. número de solicitud). Según la fuente, se devuelve en los webhooks y en la consulta, aunque el ejemplo de payload del webhook no lo incluye. Máximo 255 caracteres.                                                                        |
| `base64Document`               | string  | cond. | PDF en Base64. Requerido si no se usa `templateId` ni `documents`. Excluyente con `documents`.                                                                                                                                                                       |
| `documentFileName`             | string  | no    | Nombre del archivo que ve el firmante (con `.pdf`) cuando se usa `base64Document`. Default: `"documento.pdf"`.                                                                                                                                                       |
| `documents`                    | array   | cond. | Varios PDF en un proceso; se fusionan en uno en el orden del arreglo. Cada elemento: `{ "fileName": string, "base64String": string }`. Excluyente con `base64Document`. Ver [9](#9-proceso-con-varios-documentos).                                                   |
| `templateId`                   | number  | cond. | ID de plantilla. Requerido si no se envía `base64Document` ni `documents`. Ver [10](#10-plantillas).                                                                                                                                                                 |
| `signers`                      | array   | sí    | Firmantes. Mínimo 1. Ver [8.2](#82-objeto-signer).                                                                                                                                                                                                                   |
| `fieldPlacements`              | array   | no    | Posiciones de los campos en el PDF. Ver [8.3](#83-objeto-fieldplacement).                                                                                                                                                                                            |
| `ccEmails`                     | array   | no    | Correos en copia que reciben la invitación.                                                                                                                                                                                                                          |
| `reminderEnabled`              | boolean | no    | Activa los recordatorios automáticos a firmantes pendientes.                                                                                                                                                                                                         |
| `reminderIntervalDays`         | number  | no    | Frecuencia en días de los recordatorios. Mínimo 1, máximo 30. Requiere `reminderEnabled: true`.                                                                                                                                                                      |
| `callbackUrl`                  | string  | no    | URL propia que recibe un HTTP POST (webhook) en cada cambio de estado del proceso o de un firmante. Ver [11](#11-webhooks).                                                                                                                                          |
| `callbackSecret`               | string  | no    | Secreto HMAC-SHA256 para verificar el webhook. El hash llega en el header `X-Kiai-Signature: sha256=<hmac>`. Requiere `callbackUrl`.                                                                                                                                 |
| `callbackHeaders`              | string  | no    | JSON (como string) con headers adicionales que KIAI envía al `callbackUrl`. Ej: `{"Authorization":"Bearer token"}`. Requiere `callbackUrl`.                                                                                                                          |
| `isHandWritten`                | boolean | no    | Firma manuscrita trazada en canvas. Ver [13](#13-firma-avanzada-y-flujo-del-firmante).                                                                                                                                                                               |
| `requiresPhotographicEvidence` | boolean | no    | Exige evidencia fotográfica (selfie) del firmante. Ver [13](#13-firma-avanzada-y-flujo-del-firmante).                                                                                                                                                                |

### 8.2 Objeto `signer`

| Campo                    | Req.  | Descripción                                                                                             |
| ------------------------ | ----- | ------------------------------------------------------------------------------------------------------- |
| `firstName`              | sí    | Nombre(s) del firmante.                                                                                 |
| `lastName`               | no    | Apellido(s) del firmante.                                                                               |
| `email`                  | sí    | Correo al que se envía la invitación. **Debe ser único dentro del proceso.**                            |
| `phoneIndicative`        | cond. | Indicativo del país, p. ej. `"+57"`. Requerido con `OTP_SMS`, `OTP_WHATSAPP` o `isSendBySms`.           |
| `phoneNumber`            | cond. | Celular **sin indicativo**, p. ej. `"3216554841"`. Requerido en los mismos casos que `phoneIndicative`. |
| `identificationTypeCode` | no    | Tipo de documento de identidad. Ver tabla abajo.                                                        |
| `identificationNumber`   | no    | Número de documento.                                                                                    |
| `signingOrder`           | sí    | Orden de firma. En procesos paralelos, todos con `1`; en secuenciales, `1, 2, 3…`.                      |

Valores de `identificationTypeCode`:

| Código     | Nombre                              | País          |
| ---------- | ----------------------------------- | ------------- |
| `CC`       | Cédula de Ciudadanía                | CO            |
| `CE`       | Cédula de Extranjería               | CO            |
| `NIT`      | Número de Identificación Tributaria | CO            |
| `TI`       | Tarjeta de Identidad                | CO            |
| `PASSPORT` | Pasaporte                           | Internacional |
| `DNI`      | Documento Nacional de Identidad     | Internacional |

KIAI no documenta códigos para PEP ni PPT. Ver [15.2](#152-diferencias-con-la-implementación-actual).

### 8.3 Objeto `fieldPlacement`

Las coordenadas son **porcentaje** del tamaño de la página (independientes de la resolución). El tamaño del campo va en **píxeles** respecto a un renderizado de 1190 px de ancho (A4).

| Campo         | Tipo   | Req. | Descripción                                                                                                                  |
| ------------- | ------ | ---- | ---------------------------------------------------------------------------------------------------------------------------- |
| `signerEmail` | string | sí   | Email del firmante; debe coincidir exactamente con uno de `signers`.                                                         |
| `fieldType`   | string | sí   | `SIGNATURE` (firma), `INITIAL` (iniciales), `DATE` (fecha automática al firmar), `TEXT` (texto libre), `CHECKBOX` (casilla). |
| `label`       | string | no   | Etiqueta visible sobre el campo.                                                                                             |
| `page`        | number | sí   | Página del PDF, empieza en 1. En procesos con `documents`, página del PDF fusionado.                                         |
| `xPct`        | number | sí   | Posición horizontal, 0–100 (% desde el borde izquierdo). Ej: `12.5`.                                                         |
| `yPct`        | number | sí   | Posición vertical, 0–100 (% desde el borde superior). Ej: `78.3`.                                                            |
| `widthPx`     | number | sí   | Ancho en píxeles (referencia 1190 px de ancho).                                                                              |
| `heightPx`    | number | sí   | Alto en píxeles.                                                                                                             |

---

## 9. Proceso con varios documentos

Para que el firmante vea y firme un paquete (p. ej. solicitud + pagaré + carta de instrucciones), se usa `documents` en lugar de `base64Document`. KIAI fusiona los PDF en uno solo, en el orden del arreglo, antes de crear el proceso; el firmante firma ese único documento y lo descargado al final es el PDF fusionado con las firmas.

```json
{
  "processName": "Solicitud 000003-2026-01",
  "signatureMethod": "CLICK",
  "isSendByEmail": true,
  "documents": [
    { "fileName": "solicitud.pdf", "base64String": "<PDF_1_BASE64>" },
    { "fileName": "pagare.pdf", "base64String": "<PDF_2_BASE64>" }
  ],
  "signers": [{ "firstName": "Ana", "email": "ana@empresa.com", "signingOrder": 1 }]
}
```

Las páginas de `fieldPlacements` se cuentan sobre el PDF fusionado:

```text
páginas_acumuladas = 0
por cada PDF de "documents", en orden:
  primera_página = páginas_acumuladas + 1
  última_página  = páginas_acumuladas + total_páginas_del_pdf
  páginas_acumuladas += total_páginas_del_pdf
```

---

## 10. Plantillas

Una plantilla guarda el PDF base, firmantes predefinidos y campos posicionados. Al crear un proceso con `templateId`, solo se envían los firmantes concretos.

| Método | Ruta                               | Descripción                                                                                                             |
| ------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/Template/by-company`         | Lista las plantillas activas.                                                                                           |
| POST   | `/api/Template/create`             | Crea una plantilla (`name`, `description`, `signatureType`, `signatureFlow`, `base64Pdf`, `signersTemplate`, `schema`). |
| PUT    | `/api/Template/update`             | Actualiza nombre, descripción, firmantes o campos.                                                                      |
| GET    | `/api/Template/{id}/pdf`           | PDF de la plantilla en Base64.                                                                                          |
| PATCH  | `/api/Template/{id}/toggle-active` | Activa o desactiva la plantilla.                                                                                        |
| DELETE | `/api/Template/{id}`               | Borrado lógico. `409` si tiene procesos en curso.                                                                       |

- `schema` es un string JSON con los `fieldPlacements` de la plantilla.
- Esta integración no usa plantillas: el PDF de la solicitud se genera por cada caso.

---

## 11. Webhooks

Si el proceso se crea con `callbackUrl`, KIAI hace un HTTP POST a esa URL en cada evento.

```http
POST https://tu-servidor.com/webhook/firma
Content-Type: application/json
X-Kiai-Signature: sha256=3d1a9f2b...
X-Kiai-Event: process.completed

{
  "uuid": "b3f9a1c2-d847-4e12-9f83-2a1b5c6d7e89",
  "StatusCode": 5
}
```

| Evento (`X-Kiai-Event`) | `StatusCode` | Cuándo                                         |
| ----------------------- | ------------ | ---------------------------------------------- |
| `process.created`       | 2            | `POST /create` exitoso (proceso en `DRAFT`).   |
| `signer.signed`         | 3            | Un firmante firmó; puede haber más pendientes. |
| `signer.declined`       | 3            | Un firmante rechazó.                           |
| `process.completed`     | 5            | Todos firmaron; documento firmado disponible.  |
| `process.declined`      | 4            | Proceso rechazado definitivamente.             |
| `process.cancelled`     | 4            | `POST /{id}/cancel`.                           |
| `process.expired`       | 4            | Venció `deadlineDays`.                         |

- `signer.signed` y `signer.declined` comparten `StatusCode: 3`; se distinguen por `X-Kiai-Event`. Los tres eventos finales distintos de completado comparten `StatusCode: 4`.
- **Verificación:** `X-Kiai-Signature` es `sha256=` + HMAC-SHA256 (hex) del body crudo, sin parsear, con `callbackSecret` como clave. Comparar con `crypto.timingSafeEqual`.
- `callbackHeaders` agrega headers propios a cada llamada. Si la empresa tiene configurado un callback OAuth2 en el panel de KIAI, KIAI sobrescribe el header `Authorization`.

```js
const crypto = require("crypto");

function verifyKiaiWebhook(rawBody, signature, secret) {
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(signature || "");
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
```

⚠ **Por confirmar con KIAI** (ver [15.1](#151-pendientes-por-confirmar-con-kiai)):

- La propia fuente oficial muestra otro formato de payload en la sección "Flujo del firmante": `{ "event": "process.completed", "data": { "processId", "processUuid", "status" } }`.
- El `uuid` del webhook se traduce al `id` del proceso con `GET /api/SignatureProcess/by-request-id/{uuid}` según un ejemplo, pero la lista de endpoints solo incluye `by-uuid/{uuid}`.
- No se documenta la política de reintentos ni qué respuesta espera KIAI (se asume `2xx`).

---

## 12. Errores

Formatos de respuesta:

```json
// La mayoría de endpoints
{ "message": "Debe incluir al menos un firmante." }

// Validaciones de modelo (400)
{ "errors": ["El campo 'email' debe ser una dirección válida.", "El campo 'identificationNumber' es obligatorio."] }

// Algunos conflictos incluyen un código estable
{ "code": "CONCURRENCY_CONFLICT", "message": "Conflicto de concurrencia al registrar la firma. Intenta nuevamente." }

// Errores de autenticación (GU)
{ "error": "Refresh token inválido o expirado" }
```

| HTTP | Cuándo                                                                                              | Qué hacer                                                |
| ---- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 400  | Body faltante, mal formado o campos requeridos vacíos; cancelar un proceso finalizado.              | Leer `message` o `errors`.                               |
| 401  | Token ausente, inválido, expirado o sin claims (empresa/usuario).                                   | Pedir un token nuevo.                                    |
| 403  | Autenticado, pero sin rol suficiente o de otra empresa.                                             | Revisar roles y scopes de la credencial.                 |
| 404  | El recurso no existe o no pertenece a la empresa (`"Proceso {id} no encontrado."`).                 | Verificar el ID.                                         |
| 409  | Estado incompatible: proceso ya enviado, conflicto de concurrencia, plantilla con procesos activos. | Releer el recurso y reintentar; usar `code` si viene.    |
| 413  | PDF por encima del límite: **50 MB** en procesos y plantillas.                                      | Comprimir o dividir el PDF.                              |
| 422  | Body válido, pero la operación no aplica (p. ej. OTP incorrecto).                                   | Corregir el flujo.                                       |
| 429  | Límite de peticiones del CloudFront/WAF (no del API); el umbral varía por entorno.                  | Reintentar con backoff exponencial.                      |
| 500  | Error interno.                                                                                      | Reintentar con backoff; si persiste, reportar a soporte. |
| 503  | Dependencia caída o no configurada.                                                                 | Revisar `GET /api/BuildInfo` y reintentar.               |

- El API no devuelve un ID de correlación. Para reportar un incidente a KIAI incluir timestamp UTC, endpoint, `companyId` y el cuerpo de la respuesta.

---

## 13. Firma avanzada y flujo del firmante

### 13.1 Firma avanzada

Combinación completa: certificado digital + trazo manuscrito + selfie.

```json
{
  "signatureMethod": "ADVANCED",
  "isHandWritten": true,
  "requiresPhotographicEvidence": true,
  "fieldPlacements": [
    {
      "signerEmail": "firmante@empresa.co",
      "fieldType": "SIGNATURE",
      "label": "Firma",
      "page": 1,
      "xPct": 55,
      "yPct": 80,
      "widthPx": 200,
      "heightPx": 80
    }
  ]
}
```

- `signatureMethod: "ADVANCED"`: firma criptográfica con certificado.
- `isHandWritten: true`: el firmante traza su firma en un canvas.
- `requiresPhotographicEvidence: true`: se exige una selfie como evidencia.

### 13.2 Flujo del firmante

- El firmante no necesita cuenta en KIAI. Recibe un enlace único e intransferible: `{API_BASE}/firmar/{processUuid}?email={signerEmail}`.
- Pide su código OTP en la página de firma; el código **expira en 10 minutos**.
- Revisa el PDF completo (por defecto debe desplazarse hasta el final) y firma en el campo asignado.
- KIAI sella el documento con su hash y emite el certificado de auditoría. Si todos firmaron, el proceso pasa a `COMPLETED` y se dispara el webhook.
- KIAI ofrece además endpoints públicos `/public/{uuid}/...` para construir una UI de firma propia; no se usan en esta integración.

---

## 14. Convertir un PDF a Base64

**Node.js**

```js
const fs = require("fs");
const base64Document = fs.readFileSync("contrato.pdf").toString("base64");
```

**Python**

```python
import base64

with open("contrato.pdf", "rb") as f:
    base64Document = base64.b64encode(f.read()).decode("utf-8")
```

**Bash**

```bash
# Linux / Git Bash (una sola línea, sin saltos)
base64 -w0 contrato.pdf

# macOS
base64 -i contrato.pdf
```

**Windows (PowerShell)**

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\ruta\contrato.pdf"))
```

---

## 15. Pendientes

### 15.1 Pendientes por confirmar con KIAI

| #   | Tema                              | Detalle                                                                                                                                                        |
| --- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | URLs de producción                | La fuente oficial solo muestra el entorno DEMO. Falta confirmar la URL de GU en producción (probablemente `https://usuarios.kiai.co`) y la de Firmas.          |
| 2   | Payload del webhook               | Hay dos formatos en la fuente oficial: `{ uuid, StatusCode }` (sección Webhooks) y `{ event, data: { processId, processUuid, status } }` (Flujo del firmante). |
| 3   | UUID del webhook → ID del proceso | Un ejemplo usa `by-request-id/{uuid}`; la lista de endpoints solo tiene `by-uuid/{uuid}`.                                                                      |
| 4   | Reintentos del webhook            | No se documenta la política de reintentos ni la respuesta esperada.                                                                                            |
| 5   | `audit-trail-pdf`                 | Sin ejemplo de respuesta.                                                                                                                                      |
| 6   | `signatoryType`                   | Aparece en el detalle del firmante, pero no se documenta cómo asignarlo al crear el proceso.                                                                   |
| 7   | PEP / PPT                         | `identificationTypeCode` no incluye Permiso Especial de Permanencia ni Permiso por Protección Temporal.                                                        |

Resueltos con la fuente oficial del 2026-09-29: vigencia del token (1 hora), significado de los estados (incluido `PENDING`), paginación del listado (arreglo plano, sin total), unidades de `xPct`/`yPct` (porcentaje 0–100), valores de `fieldType`, campos obligatorios del firmante y valores de `identificationTypeCode`, formato general de webhooks, ejemplos de `/send`, `/document` y recordatorios, plantillas y formato de errores.

### 15.2 Diferencias con la implementación actual

Detectadas al contrastar la fuente oficial con el código. **No están corregidas.** El checklist completo, con riesgo y opciones de solución, está en [kiai-cambios-requeridos.md](./kiai-cambios-requeridos.md) (estas dos son K-04 y K-07).

| #   | Dónde                                                                  | Diferencia                                                                                                                                                                                                           |
| --- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `server/services/firma/kiai-firmado.mapper.ts` (`TIPO_DOCUMENTO_KIAI`) | Se envía `PA` para pasaporte; el código oficial es `PASSPORT`. También se envían `PEP` y `PPT`, que KIAI no documenta. Como el campo es opcional, lo seguro es enviar `PASSPORT` y omitir los códigos no soportados. |
| 2   | `server/services/api-kiai.ts` (`toKiaiError`)                          | Lee `message`, `error_description` y `error`, pero no el arreglo `errors` de las validaciones `400`; ante esos errores el mensaje queda genérico.                                                                    |

---

### 15.3 Swagger UI — Firma API

Especificación OpenAPI 3.0 interactiva. Prueba los endpoints directamente desde el navegador.

https://firmas-demo.kiai.co/swagger/index.html

---

### 15.4 Spec OpenAPI 3 (JSON) — importable en Postman / Insomnia

Descarga la especificación OpenAPI cruda y arrástrala a Postman (Import → File) o Insomnia (Create → Import From File). Postman generará automáticamente una colección con todos los endpoints, parámetros y ejemplos.

```json
{
  "openapi": "3.0.1",
  "info": {
    "title": "Kiai Firma Integraciones API",
    "description": "API para integraciones de firma electrónica",
    "contact": {
      "name": "Kiai",
      "url": "https://www.kiai.co",
      "email": "soporte@kiai.co"
    },
    "version": "v1"
  },
  "paths": {
    "/api/v1/pagares/{id}/llenado": {
      "post": {
        "tags": ["AccionesSobrePagaresV1"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/LlenadoV1Request"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/LlenadoV1Request"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/LlenadoV1Request"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "409": {
            "description": "Conflict",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/pagares/{id}/cierre": {
      "post": {
        "tags": ["AccionesSobrePagaresV1"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CierreV1Request"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CierreV1Request"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CierreV1Request"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "409": {
            "description": "Conflict",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/procesos/{id}/datos": {
      "put": {
        "tags": ["AccionesSobreProcesos"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/DatosRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/DatosRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/DatosRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/{id}": {
      "put": {
        "tags": ["AccionesSobreProcesos"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/EdicionRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/EdicionRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/EdicionRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "get": {
        "tags": ["Procesos"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/{id}/cancelacion": {
      "post": {
        "tags": ["AccionesSobreProcesos"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/{id}/reenvios": {
      "post": {
        "tags": ["AccionesSobreProcesos"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "rol",
            "in": "query",
            "schema": {
              "type": "string"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ReenvioRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/ReenvioRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/ReenvioRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/{id}/correcciones": {
      "post": {
        "tags": ["AccionesSobreProcesos"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CorreccionRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CorreccionRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CorreccionRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/admin/aliados/report": {
      "get": {
        "tags": ["AdminAliados"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/GUAliadoReportItem"
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/admin/aliados/billing": {
      "post": {
        "tags": ["AdminAliados"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/AliadoBillingRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/AliadoBillingRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/AliadoBillingRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/AliadoBillingItem"
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/admin/empresas/snapshot": {
      "get": {
        "tags": ["AdminEmpresas"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/GUCompanySnapshotItem"
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/admin/empresas/stats": {
      "get": {
        "tags": ["AdminEmpresas"],
        "parameters": [
          {
            "name": "from",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "to",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/EmpresaStatsItem"
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/admin/empresas/{companyId}/callback-oauth": {
      "get": {
        "tags": ["AdminEmpresas"],
        "parameters": [
          {
            "name": "companyId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CallbackOAuthReadDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      },
      "put": {
        "tags": ["AdminEmpresas"],
        "parameters": [
          {
            "name": "companyId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CallbackOAuthWriteDto"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CallbackOAuthWriteDto"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CallbackOAuthWriteDto"
              }
            }
          }
        },
        "responses": {
          "204": {
            "description": "No Content"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      },
      "delete": {
        "tags": ["AdminEmpresas"],
        "parameters": [
          {
            "name": "companyId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "204": {
            "description": "No Content"
          }
        }
      }
    },
    "/api/admin/usuarios": {
      "get": {
        "tags": ["AdminUsuarios"],
        "parameters": [
          {
            "name": "PageNumber",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          },
          {
            "name": "PageSize",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          },
          {
            "name": "Search",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "RoleCode",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "IsActive",
            "in": "query",
            "schema": {
              "type": "boolean"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "post": {
        "tags": ["AdminUsuarios"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateCompanyUserRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateCompanyUserRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CreateCompanyUserRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/admin/usuarios/accept-invitation": {
      "post": {
        "tags": ["AdminUsuarios"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/AcceptInvitationRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/AcceptInvitationRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/AcceptInvitationRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/admin/usuarios/{userId}": {
      "patch": {
        "tags": ["AdminUsuarios"],
        "parameters": [
          {
            "name": "userId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateCompanyUserRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateCompanyUserRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateCompanyUserRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "delete": {
        "tags": ["AdminUsuarios"],
        "parameters": [
          {
            "name": "userId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/admin/usuarios/{userId}/remove": {
      "delete": {
        "tags": ["AdminUsuarios"],
        "parameters": [
          {
            "name": "userId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/admin/usuarios/roles": {
      "get": {
        "tags": ["AdminUsuarios"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/admin/usuarios/segments": {
      "get": {
        "tags": ["AdminUsuarios"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/admin/usuarios/identification-types": {
      "get": {
        "tags": ["AdminUsuarios"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/admin/usuarios/country-codes": {
      "get": {
        "tags": ["AdminUsuarios"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/admin/usuarios/asignar": {
      "post": {
        "tags": ["AdminUsuarios"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/AsignarUsuarioEmpresaRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/AsignarUsuarioEmpresaRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/AsignarUsuarioEmpresaRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/auth/sso": {
      "post": {
        "tags": ["Auth"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SsoRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/SsoRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/SsoRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/auth/mis-empresas": {
      "get": {
        "tags": ["Auth"],
        "responses": {
          "200": {
            "description": "OK"
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/auth/cambiar-empresa": {
      "post": {
        "tags": ["Auth"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CambiarEmpresaRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CambiarEmpresaRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CambiarEmpresaRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "403": {
            "description": "Forbidden",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/auth/refresh": {
      "post": {
        "tags": ["Auth"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RefreshRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/RefreshRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/RefreshRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/auth/revoke": {
      "post": {
        "tags": ["Auth"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RefreshRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/RefreshRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/RefreshRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/billing/summary": {
      "get": {
        "tags": ["Billing"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/BillingSummaryDto"
                }
              }
            }
          },
          "204": {
            "description": "No Content"
          }
        }
      }
    },
    "/api/billing/consumptions": {
      "get": {
        "tags": ["Billing"],
        "parameters": [
          {
            "name": "page",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 1
            }
          },
          {
            "name": "pageSize",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 20
            }
          },
          {
            "name": "category",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "from",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "to",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ConsumptionItemDtoPagedResult"
                }
              }
            }
          }
        }
      }
    },
    "/api/billing/chart-data": {
      "get": {
        "tags": ["Billing"],
        "parameters": [
          {
            "name": "days",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 30
            }
          },
          {
            "name": "from",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "to",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/BillingChartDataDto"
                }
              }
            }
          },
          "204": {
            "description": "No Content"
          }
        }
      }
    },
    "/api/billing/stats": {
      "get": {
        "tags": ["Billing"],
        "parameters": [
          {
            "name": "days",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 30
            }
          },
          {
            "name": "from",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "to",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/BillingStatsDto"
                }
              }
            }
          },
          "204": {
            "description": "No Content"
          }
        }
      }
    },
    "/api/billing/sync": {
      "post": {
        "tags": ["Billing"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/BillingSyncRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/BillingSyncRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/BillingSyncRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/billing/bolsa/quote": {
      "get": {
        "tags": ["Billing"],
        "parameters": [
          {
            "name": "quantity",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/BolsaQuoteDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/billing/bolsa/purchase": {
      "post": {
        "tags": ["Billing"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/BolsaPurchaseRequestDto"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/BolsaPurchaseRequestDto"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/BolsaPurchaseRequestDto"
              }
            }
          }
        },
        "responses": {
          "201": {
            "description": "Created",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/BolsaPurchaseResultDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/BuildInfo": {
      "get": {
        "tags": ["BuildInfo"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/BuildInfoDto"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/BuildInfoDto"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/BuildInfoDto"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaign": {
      "get": {
        "tags": ["Campaign"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/CampaignDto"
                  }
                }
              }
            }
          }
        }
      },
      "post": {
        "tags": ["Campaign"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateCampaignRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateCampaignRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CreateCampaignRequest"
              }
            }
          }
        },
        "responses": {
          "201": {
            "description": "Created",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaign/{id}": {
      "get": {
        "tags": ["Campaign"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaign/{id}/upload-rows": {
      "post": {
        "tags": ["Campaign"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/UploadCampaignRowsRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/UploadCampaignRowsRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/UploadCampaignRowsRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaign/{id}/preview/{rowNumber}": {
      "get": {
        "tags": ["Campaign"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "rowNumber",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignPreviewDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaign/{id}/send": {
      "post": {
        "tags": ["Campaign"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaign/{id}/retry-failed": {
      "post": {
        "tags": ["Campaign"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaign/{id}/cancel-all": {
      "post": {
        "tags": ["Campaign"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft": {
      "post": {
        "tags": ["CampaignDraft"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SaveCampaignDraftRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/SaveCampaignDraftRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/SaveCampaignDraftRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDraftDto"
                }
              }
            }
          },
          "403": {
            "description": "Forbidden",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      },
      "get": {
        "tags": ["CampaignDraft"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/CampaignDraftDto"
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}": {
      "get": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDraftDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/excel-template": {
      "get": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/upload-excel": {
      "post": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "multipart/form-data": {
              "schema": {
                "type": "object",
                "properties": {
                  "file": {
                    "type": "string",
                    "format": "binary"
                  }
                }
              },
              "encoding": {
                "file": {
                  "style": "form"
                }
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UploadExcelResponse"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/items/{itemId}/render": {
      "get": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "itemId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/RenderItemPreviewResponse"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/items/{itemId}/render-pdf": {
      "get": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "itemId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/excel-original": {
      "get": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/send": {
      "post": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SendCampaignDraftRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/SendCampaignDraftRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/SendCampaignDraftRequest"
              }
            }
          }
        },
        "responses": {
          "202": {
            "description": "Accepted"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/duplicate": {
      "post": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "201": {
            "description": "Created",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDraftDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/sample-pdf": {
      "get": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "mt",
            "in": "query",
            "schema": {
              "type": "number",
              "format": "double",
              "default": 2.54
            }
          },
          {
            "name": "mr",
            "in": "query",
            "schema": {
              "type": "number",
              "format": "double",
              "default": 2.54
            }
          },
          {
            "name": "mb",
            "in": "query",
            "schema": {
              "type": "number",
              "format": "double",
              "default": 2.54
            }
          },
          {
            "name": "ml",
            "in": "query",
            "schema": {
              "type": "number",
              "format": "double",
              "default": 2.54
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/signature-positions": {
      "put": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SaveSignaturePositionsRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/SaveSignaturePositionsRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/SaveSignaturePositionsRequest"
              }
            }
          }
        },
        "responses": {
          "204": {
            "description": "No Content"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/reset-items": {
      "post": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDraftDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/common-signers-config": {
      "put": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SaveCommonSignersConfigRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/SaveCommonSignersConfigRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/SaveCommonSignersConfigRequest"
              }
            }
          }
        },
        "responses": {
          "204": {
            "description": "No Content"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/CampaignDraft/{draftId}/cancel-all": {
      "post": {
        "tags": ["CampaignDraft"],
        "parameters": [
          {
            "name": "draftId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {}
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaigns": {
      "get": {
        "tags": ["Campaigns"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/CampaignDto"
                  }
                }
              }
            }
          }
        }
      },
      "post": {
        "tags": ["Campaigns"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateCampaignRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateCampaignRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CreateCampaignRequest"
              }
            }
          }
        },
        "responses": {
          "201": {
            "description": "Created",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaigns/{id}": {
      "get": {
        "tags": ["Campaigns"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaigns/{id}/upload-rows": {
      "post": {
        "tags": ["Campaigns"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/UploadCampaignRowsRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/UploadCampaignRowsRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/UploadCampaignRowsRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaigns/{id}/preview/{rowNumber}": {
      "get": {
        "tags": ["Campaigns"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "uuid"
            }
          },
          {
            "name": "rowNumber",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignPreviewDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaigns/{id}/send": {
      "post": {
        "tags": ["Campaigns"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Campaigns/{id}/retry-failed": {
      "post": {
        "tags": ["Campaigns"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CampaignDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/configuracion/envios": {
      "get": {
        "tags": ["ConfiguracionDeEnvios"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "put": {
        "tags": ["ConfiguracionDeEnvios"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ConfiguracionDeEnviosRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/ConfiguracionDeEnviosRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/ConfiguracionDeEnviosRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/configuracion/correos": {
      "get": {
        "tags": ["CorreosDeLaInstitucion"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/configuracion/correos/{tipo}": {
      "put": {
        "tags": ["CorreosDeLaInstitucion"],
        "parameters": [
          {
            "name": "tipo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TextoDeCorreoRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/TextoDeCorreoRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/TextoDeCorreoRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "delete": {
        "tags": ["CorreosDeLaInstitucion"],
        "parameters": [
          {
            "name": "tipo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/configuracion/correos/{tipo}/vista-previa": {
      "post": {
        "tags": ["CorreosDeLaInstitucion"],
        "parameters": [
          {
            "name": "tipo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TextoDeCorreoRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/TextoDeCorreoRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/TextoDeCorreoRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/pagares": {
      "get": {
        "tags": ["DocumentosDiligenciables"],
        "parameters": [
          {
            "name": "PageNumber",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          },
          {
            "name": "PageSize",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          },
          {
            "name": "Estado",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "Buscar",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "Saltar",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/pagares/resumen": {
      "get": {
        "tags": ["DocumentosDiligenciables"],
        "parameters": [
          {
            "name": "buscar",
            "in": "query",
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/pagares/{processId}": {
      "get": {
        "tags": ["DocumentosDiligenciables"],
        "parameters": [
          {
            "name": "processId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/pagares/{processId}/pdf": {
      "get": {
        "tags": ["DocumentosDiligenciables"],
        "parameters": [
          {
            "name": "processId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/pagares/{processId}/cierre": {
      "post": {
        "tags": ["DocumentosDiligenciables"],
        "parameters": [
          {
            "name": "processId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CerrarPagareRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CerrarPagareRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CerrarPagareRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/procesos-diligenciables": {
      "get": {
        "tags": ["DocumentosDiligenciables"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/procesos/{processId}/diligenciar": {
      "post": {
        "tags": ["DocumentosDiligenciables"],
        "parameters": [
          {
            "name": "processId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/DiligenciarDocumentoRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/DiligenciarDocumentoRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/DiligenciarDocumentoRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/plantillas/{id}/crear-proceso": {
      "post": {
        "tags": ["DocumentosDiligenciables"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CrearProcesoDesdePlantillaRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CrearProcesoDesdePlantillaRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CrearProcesoDesdePlantillaRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/plantillas": {
      "post": {
        "tags": ["DocumentosDiligenciables"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/GuardarDiligenciablePlantillaRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/GuardarDiligenciablePlantillaRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/GuardarDiligenciablePlantillaRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "get": {
        "tags": ["DocumentosDiligenciables"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/plantillas/{id}": {
      "get": {
        "tags": ["DocumentosDiligenciables"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/DocumentosDiligenciables/inyectar": {
      "post": {
        "tags": ["DocumentosDiligenciables"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InyectarCamposRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/InyectarCamposRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/InyectarCamposRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/{id}/notificaciones": {
      "get": {
        "tags": ["DocumentosYAvisosDeProceso"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/{id}/notificaciones/reporte": {
      "get": {
        "tags": ["DocumentosYAvisosDeProceso"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/{id}/avisos": {
      "get": {
        "tags": ["DocumentosYAvisosDeProceso"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "pagina",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 1
            }
          },
          {
            "name": "tamano",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 20
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/{id}/documentos/{orden}/pdf": {
      "get": {
        "tags": ["DocumentosYAvisosDeProceso"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "orden",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/{id}/documentos/zip": {
      "get": {
        "tags": ["DocumentosYAvisosDeProceso"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/email-logs": {
      "get": {
        "tags": ["EmailLogs"],
        "parameters": [
          {
            "name": "email",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "processId",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "status",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "from",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "to",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "pageNumber",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 1
            }
          },
          {
            "name": "pageSize",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 20
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/kiai-app/empresa": {
      "get": {
        "tags": ["Empresa"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EmpresaConfigResponse"
                }
              }
            }
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      },
      "put": {
        "tags": ["Empresa"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ActualizarEmpresaRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/ActualizarEmpresaRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/ActualizarEmpresaRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EmpresaConfigResponse"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Envelope/by-company": {
      "get": {
        "tags": ["Envelope"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/EnvelopeDto"
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/Envelope": {
      "post": {
        "tags": ["Envelope"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateEnvelopeRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateEnvelopeRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CreateEnvelopeRequest"
              }
            }
          }
        },
        "responses": {
          "201": {
            "description": "Created",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EnvelopeDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Envelope/{uuid}/process": {
      "post": {
        "tags": ["Envelope"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/AddProcessToEnvelopeRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/AddProcessToEnvelopeRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/AddProcessToEnvelopeRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EnvelopeDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Envelope/{uuid}/process/{processId}": {
      "delete": {
        "tags": ["Envelope"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "processId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EnvelopeDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Envelope/{uuid}/state": {
      "patch": {
        "tags": ["Envelope"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateEnvelopeStateRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateEnvelopeStateRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateEnvelopeStateRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EnvelopeDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/firmas/{token}": {
      "post": {
        "tags": ["FirmaDelFirmante"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/FirmarRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/FirmarRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/FirmarRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "get": {
        "tags": ["Firmas"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/firmas/{token}/documentos/{orden}": {
      "get": {
        "tags": ["Firmas"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "orden",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/firmas/{token}/desafio": {
      "post": {
        "tags": ["Firmas"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/firmas/{token}/validacion": {
      "post": {
        "tags": ["Firmas"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ValidarCodigoRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/ValidarCodigoRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/ValidarCodigoRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/pagares/formatos": {
      "get": {
        "tags": ["FormatosDePagareV1"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/FormatoV1Resumen"
                  }
                }
              },
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/FormatoV1Resumen"
                  }
                }
              },
              "text/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/FormatoV1Resumen"
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/pagares/formatos/{formatoId}": {
      "get": {
        "tags": ["FormatosDePagareV1"],
        "parameters": [
          {
            "name": "formatoId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/FormatoV1"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/FormatoV1"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/FormatoV1"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/integracion": {
      "get": {
        "tags": ["Integracion"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "put": {
        "tags": ["Integracion"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/GuardarIntegracionRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/GuardarIntegracionRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/GuardarIntegracionRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/integracion/secreto": {
      "post": {
        "tags": ["Integracion"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/integracion/prueba": {
      "post": {
        "tags": ["Integracion"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/integracion/avisos": {
      "get": {
        "tags": ["Integracion"],
        "parameters": [
          {
            "name": "procesoId",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "estado",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "pagina",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 1
            }
          },
          {
            "name": "tamano",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 20
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/integracion/avisos/{id}/reintento": {
      "post": {
        "tags": ["Integracion"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/marcas/{companyId}/logo": {
      "get": {
        "tags": ["Marcas"],
        "parameters": [
          {
            "name": "companyId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/modulos": {
      "get": {
        "tags": ["Modulos"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ModulosActivos"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ModulosActivos"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ModulosActivos"
                }
              }
            }
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/pagares": {
      "post": {
        "tags": ["PagaresV1"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/EmisionDePagareV1Request"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/EmisionDePagareV1Request"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/EmisionDePagareV1Request"
              }
            }
          }
        },
        "responses": {
          "201": {
            "description": "Created",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              }
            }
          },
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              }
            }
          },
          "402": {
            "description": "Payment Required",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "409": {
            "description": "Conflict",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      },
      "get": {
        "tags": ["PagaresV1"],
        "parameters": [
          {
            "name": "$top",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 20
            }
          },
          {
            "name": "$skip",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 0
            }
          },
          {
            "name": "estado",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "buscar",
            "in": "query",
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/PagareV1PaginaV1"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareV1PaginaV1"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareV1PaginaV1"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ValidationProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/pagares/por-referencia/{referencia}": {
      "get": {
        "tags": ["PagaresV1"],
        "parameters": [
          {
            "name": "referencia",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/pagares/{id}": {
      "get": {
        "tags": ["PagaresV1"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagareDetalleV1"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "text/plain": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "text/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/pagares/{id}/pdf": {
      "get": {
        "tags": ["PagaresV1"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/pdf": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              },
              "application/problem+json": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/pdf": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/problem+json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/PdfSign/merge": {
      "post": {
        "tags": ["PdfSign"],
        "requestBody": {
          "content": {
            "multipart/form-data": {
              "schema": {
                "type": "object",
                "properties": {
                  "files": {
                    "type": "array",
                    "items": {
                      "type": "string",
                      "format": "binary"
                    }
                  }
                }
              },
              "encoding": {
                "files": {
                  "style": "form"
                }
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/PdfSign": {
      "post": {
        "tags": ["PdfSign"],
        "requestBody": {
          "content": {
            "multipart/form-data": {
              "schema": {
                "type": "object",
                "properties": {
                  "pdf": {
                    "type": "string",
                    "format": "binary"
                  }
                }
              },
              "encoding": {
                "pdf": {
                  "style": "form"
                }
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "503": {
            "description": "Service Unavailable"
          }
        }
      }
    },
    "/api/public/verify": {
      "post": {
        "tags": ["PdfVerify"],
        "requestBody": {
          "content": {
            "multipart/form-data": {
              "schema": {
                "type": "object",
                "properties": {
                  "file": {
                    "type": "string",
                    "format": "binary"
                  }
                }
              },
              "encoding": {
                "file": {
                  "style": "form"
                }
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/kiai-app/perfil": {
      "get": {
        "tags": ["Perfil"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PerfilDto"
                }
              }
            }
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      },
      "put": {
        "tags": ["Perfil"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ActualizarPerfilDto"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/ActualizarPerfilDto"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/ActualizarPerfilDto"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PerfilDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/kiai-app/perfil/empresa": {
      "put": {
        "tags": ["Perfil"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ActualizarEmpresaDto"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/ActualizarEmpresaDto"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/ActualizarEmpresaDto"
              }
            }
          }
        },
        "responses": {
          "204": {
            "description": "No Content"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/plantillas": {
      "post": {
        "tags": ["Plantillas"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RegistrarPlantillaRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/RegistrarPlantillaRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/RegistrarPlantillaRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "get": {
        "tags": ["Plantillas"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/plantillas/{codigo}": {
      "get": {
        "tags": ["Plantillas"],
        "parameters": [
          {
            "name": "codigo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/plantillas/preview": {
      "post": {
        "tags": ["Plantillas"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PrevisualizarPlantillaRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/PrevisualizarPlantillaRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/PrevisualizarPlantillaRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/plantillas/{codigo}/baja": {
      "post": {
        "tags": ["Plantillas"],
        "parameters": [
          {
            "name": "codigo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/plantillas/{codigo}/activacion": {
      "post": {
        "tags": ["Plantillas"],
        "parameters": [
          {
            "name": "codigo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos": {
      "post": {
        "tags": ["Procesos"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "get": {
        "tags": ["Procesos"],
        "parameters": [
          {
            "name": "Estado",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "Origen",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "Referencia",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "Desde",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "Hasta",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "Pagina",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          },
          {
            "name": "Tamano",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          },
          {
            "name": "CodigoSobre",
            "in": "query",
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/manuales": {
      "post": {
        "tags": ["Procesos"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/procesos/by-referencia/{referencia}": {
      "get": {
        "tags": ["Procesos"],
        "parameters": [
          {
            "name": "referencia",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/firmas/{token}/rechazo": {
      "post": {
        "tags": ["RechazoDelFirmante"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/firmas/{token}/documentos/{orden}/revision": {
      "post": {
        "tags": ["RevisionDelFirmante"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "orden",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/SignatureProcess/bulk-download": {
      "post": {
        "tags": ["SignatureProcess"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/BulkDownloadRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/BulkDownloadRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/BulkDownloadRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/zip": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              },
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "503": {
            "description": "Service Unavailable"
          }
        }
      }
    },
    "/api/SignatureProcess/validate-document": {
      "post": {
        "tags": ["SignatureProcess"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ValidateDocumentRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/ValidateDocumentRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/ValidateDocumentRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ValidateDocumentResult"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/create": {
      "post": {
        "tags": ["SignatureProcess"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateSignatureProcessRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateSignatureProcessRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CreateSignatureProcessRequest"
              }
            }
          }
        },
        "responses": {
          "201": {
            "description": "Created",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SignatureProcessDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/by-company": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "filterUserIds",
            "in": "query",
            "schema": {
              "type": "array",
              "items": {
                "type": "string",
                "format": "uuid"
              }
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/SignatureProcessDto"
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SignatureProcessDetailDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      },
      "put": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateSignatureProcessRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateSignatureProcessRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateSignatureProcessRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "403": {
            "description": "Forbidden",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/by-uuid/{uuid}": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SignatureProcessDetailDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/reminder-settings": {
      "put": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/UpsertProcessReminderSettingsRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/UpsertProcessReminderSettingsRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/UpsertProcessReminderSettingsRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProcessReminderSettingsDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/send": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/enviar-boveda": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/cancel": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/extend": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ExtendSignatureProcessRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/ExtendSignatureProcessRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/ExtendSignatureProcessRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/reminders/send": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/{uuid}": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PublicProcessDetailDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/by-signer-token/{token}": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SignerTokenResolutionDto"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/by-request-id/{requestId}": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "requestId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SignatureProcessDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/document": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProcessDocumentDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/audit-trail-pdf": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProcessDocumentDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/{uuid}/document": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProcessDocumentDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/{uuid}/audit-trail-pdf": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProcessDocumentDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/by-signer-token/{token}/document": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProcessDocumentDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/by-signer-token/{token}/audit-trail-pdf": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProcessDocumentDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/by-signer-token/{token}/resend": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "token",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/SignatureProcess/public/{uuid}/otp/request": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RequestPublicOtpRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/RequestPublicOtpRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/RequestPublicOtpRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "409": {
            "description": "Conflict",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "429": {
            "description": "Too Many Requests",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "501": {
            "description": "Not Implemented"
          }
        }
      }
    },
    "/api/SignatureProcess/public/{uuid}/otp/validate": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ValidatePublicOtpRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/ValidatePublicOtpRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/ValidatePublicOtpRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/{uuid}/sign": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SubmitSignatureRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/SubmitSignatureRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/SubmitSignatureRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "409": {
            "description": "Conflict",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/{uuid}/decline": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/DeclineSignatureRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/DeclineSignatureRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/DeclineSignatureRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/{uuid}/events/opened": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TrackPublicLinkOpenedRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/TrackPublicLinkOpenedRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/TrackPublicLinkOpenedRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/public/{uuid}/events/tyc-accepted": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TrackTycAcceptedRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/TrackTycAcceptedRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/TrackTycAcceptedRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/document/original": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProcessDocumentDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/document/signed": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProcessDocumentDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/Process/create-by-documents": {
      "post": {
        "tags": ["SignatureProcess"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateByDocumentsCompatRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateByDocumentsCompatRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CreateByDocumentsCompatRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        },
        "deprecated": true
      }
    },
    "/api/v1/Document/ByRequestId/{uuid}": {
      "get": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "uuid",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignatureProcess/{id}/signers/{signerId}/reminders/send": {
      "post": {
        "tags": ["SignatureProcess"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "signerId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "409": {
            "description": "Conflict",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignerContact": {
      "get": {
        "tags": ["SignerContact"],
        "parameters": [
          {
            "name": "IdentificationNumber",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "FullName",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "Email",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "PhoneNumber",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "PageNumber",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          },
          {
            "name": "PageSize",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PagedSignerContactResponse"
                }
              }
            }
          }
        }
      },
      "post": {
        "tags": ["SignerContact"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateSignerContactRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateSignerContactRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CreateSignerContactRequest"
              }
            }
          }
        },
        "responses": {
          "201": {
            "description": "Created",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SignerContactDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "409": {
            "description": "Conflict",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignerContact/{id}": {
      "put": {
        "tags": ["SignerContact"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateSignerContactRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateSignerContactRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateSignerContactRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SignerContactDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "409": {
            "description": "Conflict",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      },
      "delete": {
        "tags": ["SignerContact"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "204": {
            "description": "No Content"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/SignerContact/bulk-import": {
      "post": {
        "tags": ["SignerContact"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/BulkCreateSignerContactRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/BulkCreateSignerContactRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/BulkCreateSignerContactRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/BulkImportSignerContactResult"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/sobres": {
      "post": {
        "tags": ["SobresDefiniciones"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/DefinirSobreRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/DefinirSobreRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/DefinirSobreRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "get": {
        "tags": ["SobresDefiniciones"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/sobres/{codigo}": {
      "get": {
        "tags": ["SobresDefiniciones"],
        "parameters": [
          {
            "name": "codigo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      },
      "put": {
        "tags": ["SobresDefiniciones"],
        "parameters": [
          {
            "name": "codigo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/DefinirSobreRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/DefinirSobreRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/DefinirSobreRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/Template/create": {
      "post": {
        "tags": ["Template"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateTemplateRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateTemplateRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/CreateTemplateRequest"
              }
            }
          }
        },
        "responses": {
          "201": {
            "description": "Created",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/TemplateDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "409": {
            "description": "Conflict",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Template/by-company": {
      "get": {
        "tags": ["Template"],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/TemplateDto"
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/Template/update": {
      "put": {
        "tags": ["Template"],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateTemplateRequest"
              }
            },
            "text/json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateTemplateRequest"
              }
            },
            "application/*+json": {
              "schema": {
                "$ref": "#/components/schemas/UpdateTemplateRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/TemplateDto"
                }
              }
            }
          },
          "400": {
            "description": "Bad Request",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          },
          "409": {
            "description": "Conflict",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Template/{id}/pdf": {
      "get": {
        "tags": ["Template"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {}
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Template/{id}": {
      "delete": {
        "tags": ["Template"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "204": {
            "description": "No Content"
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/Template/{id}/toggle-active": {
      "patch": {
        "tags": ["Template"],
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/TemplateDto"
                }
              }
            }
          },
          "404": {
            "description": "Not Found",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/trazabilidad": {
      "get": {
        "tags": ["Trazabilidad"],
        "parameters": [
          {
            "name": "canal",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "processId",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "destinatario",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "status",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "from",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "to",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "pageNumber",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 1
            }
          },
          {
            "name": "pageSize",
            "in": "query",
            "schema": {
              "type": "integer",
              "format": "int32",
              "default": 20
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          },
          "401": {
            "description": "Unauthorized",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProblemDetails"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/plantillas/{codigo}/versiones": {
      "get": {
        "tags": ["VersionesDePlantilla"],
        "parameters": [
          {
            "name": "codigo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/plantillas/{codigo}/versiones/{numero}": {
      "get": {
        "tags": ["VersionesDePlantilla"],
        "parameters": [
          {
            "name": "codigo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "numero",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/plantillas/{codigo}/versiones/{numero}/pdf": {
      "get": {
        "tags": ["VersionesDePlantilla"],
        "parameters": [
          {
            "name": "codigo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "numero",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK",
            "content": {
              "text/plain": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              },
              "application/json": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              },
              "text/json": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/plantillas/{codigo}/versiones/{numero}/restauracion": {
      "post": {
        "tags": ["VersionesDePlantilla"],
        "parameters": [
          {
            "name": "codigo",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "numero",
            "in": "path",
            "required": true,
            "schema": {
              "type": "integer",
              "format": "int32"
            }
          }
        ],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    },
    "/api/v1/webhooks/ses": {
      "post": {
        "tags": ["WebhookSes"],
        "responses": {
          "200": {
            "description": "OK"
          }
        }
      }
    }
  },
  "components": {
    "schemas": {
      "AcceptInvitationRequest": {
        "type": "object",
        "properties": {
          "token": {
            "type": "string",
            "nullable": true
          },
          "password": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ActualizarCustomizationRequest": {
        "type": "object",
        "properties": {
          "aliasApp": {
            "maxLength": 100,
            "type": "string",
            "nullable": true
          },
          "aliasCall": {
            "maxLength": 100,
            "type": "string",
            "nullable": true
          },
          "tagLine": {
            "maxLength": 200,
            "type": "string",
            "nullable": true
          },
          "logoUrl": {
            "maxLength": 500,
            "type": "string",
            "nullable": true
          },
          "logoBase64": {
            "type": "string",
            "nullable": true
          },
          "primaryColor": {
            "maxLength": 20,
            "type": "string",
            "nullable": true
          },
          "secondaryColor": {
            "maxLength": 20,
            "type": "string",
            "nullable": true
          },
          "accentColor": {
            "maxLength": 20,
            "type": "string",
            "nullable": true
          },
          "welcomeMessage": {
            "maxLength": 1000,
            "type": "string",
            "nullable": true
          },
          "senderEmail": {
            "maxLength": 100,
            "type": "string",
            "format": "email",
            "nullable": true
          },
          "senderName": {
            "maxLength": 100,
            "type": "string",
            "nullable": true
          },
          "emailFooter": {
            "maxLength": 2000,
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ActualizarEmpresaDto": {
        "type": "object",
        "properties": {
          "razonSocial": {
            "type": "string",
            "nullable": true
          },
          "correo": {
            "type": "string",
            "nullable": true
          },
          "telefono": {
            "type": "string",
            "nullable": true
          },
          "direccion": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ActualizarEmpresaRequest": {
        "required": ["email", "name"],
        "type": "object",
        "properties": {
          "name": {
            "maxLength": 200,
            "minLength": 1,
            "type": "string"
          },
          "legalName": {
            "maxLength": 200,
            "type": "string",
            "nullable": true
          },
          "email": {
            "maxLength": 100,
            "minLength": 1,
            "type": "string",
            "format": "email"
          },
          "mobileNumber": {
            "maxLength": 20,
            "type": "string",
            "nullable": true
          },
          "phone": {
            "maxLength": 20,
            "type": "string",
            "nullable": true
          },
          "address": {
            "maxLength": 300,
            "type": "string",
            "nullable": true
          },
          "city": {
            "maxLength": 100,
            "type": "string",
            "nullable": true
          },
          "brandColor": {
            "maxLength": 20,
            "type": "string",
            "nullable": true
          },
          "requireRepresentativeSignature": {
            "type": "boolean",
            "nullable": true
          },
          "lowBalanceThreshold": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "customization": {
            "$ref": "#/components/schemas/ActualizarCustomizationRequest"
          }
        },
        "additionalProperties": false
      },
      "ActualizarPerfilDto": {
        "type": "object",
        "properties": {
          "nombres": {
            "type": "string",
            "nullable": true
          },
          "apellidos": {
            "type": "string",
            "nullable": true
          },
          "identificacion": {
            "type": "string",
            "nullable": true
          },
          "telefono": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "AddProcessToEnvelopeRequest": {
        "required": ["processId"],
        "type": "object",
        "properties": {
          "processId": {
            "type": "string",
            "format": "uuid"
          }
        },
        "additionalProperties": false
      },
      "AliadoBillingCompany": {
        "type": "object",
        "properties": {
          "companyId": {
            "type": "string",
            "format": "uuid"
          },
          "allyNit": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "AliadoBillingItem": {
        "type": "object",
        "properties": {
          "allyNit": {
            "type": "string",
            "nullable": true
          },
          "companyId": {
            "type": "string",
            "format": "uuid"
          },
          "consumed": {
            "type": "integer",
            "format": "int32"
          },
          "planMax": {
            "type": "integer",
            "format": "int32"
          },
          "excess": {
            "type": "integer",
            "format": "int32"
          },
          "planCode": {
            "type": "string",
            "nullable": true
          },
          "cycleMax": {
            "type": "integer",
            "format": "int32"
          },
          "cycleRemaining": {
            "type": "integer",
            "format": "int32"
          },
          "cycleUsed": {
            "type": "integer",
            "format": "int32"
          },
          "cycleStart": {
            "type": "string",
            "format": "date",
            "nullable": true
          },
          "cycleEnd": {
            "type": "string",
            "format": "date",
            "nullable": true
          },
          "cycleActive": {
            "type": "boolean"
          },
          "totalValuePlan": {
            "type": "number",
            "format": "double",
            "nullable": true
          },
          "monthly": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/AliadoMonthlyConsumo"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "AliadoBillingRequest": {
        "type": "object",
        "properties": {
          "from": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "to": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "companies": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/AliadoBillingCompany"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "AliadoMonthlyConsumo": {
        "type": "object",
        "properties": {
          "month": {
            "type": "string",
            "nullable": true
          },
          "count": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "AsignarUsuarioEmpresaRequest": {
        "required": ["email", "roleCode"],
        "type": "object",
        "properties": {
          "email": {
            "maxLength": 256,
            "minLength": 1,
            "type": "string",
            "format": "email"
          },
          "roleCode": {
            "maxLength": 50,
            "minLength": 1,
            "type": "string"
          }
        },
        "additionalProperties": false
      },
      "BillingByTypeDto": {
        "type": "object",
        "properties": {
          "label": {
            "type": "string",
            "nullable": true
          },
          "value": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "BillingChartDataDto": {
        "type": "object",
        "properties": {
          "monthly": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/BillingMonthlyBucketDto"
            },
            "nullable": true
          },
          "byType": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/BillingByTypeDto"
            },
            "nullable": true
          },
          "movements": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/BillingMovementDto"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "BillingMonthlyBucketDto": {
        "type": "object",
        "properties": {
          "label": {
            "type": "string",
            "nullable": true
          },
          "consumed": {
            "type": "integer",
            "format": "int32"
          },
          "remaining": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "BillingMovementDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "date": {
            "type": "string",
            "format": "date-time"
          },
          "type": {
            "type": "string",
            "nullable": true
          },
          "description": {
            "type": "string",
            "nullable": true
          },
          "quantity": {
            "type": "integer",
            "format": "int32"
          },
          "balanceAfter": {
            "type": "integer",
            "format": "int32"
          },
          "status": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "BillingStatBucketDto": {
        "type": "object",
        "properties": {
          "label": {
            "type": "string",
            "nullable": true
          },
          "completed": {
            "type": "integer",
            "format": "int32"
          },
          "inProgress": {
            "type": "integer",
            "format": "int32"
          },
          "expired": {
            "type": "integer",
            "format": "int32"
          },
          "cancelled": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "BillingStatCountDto": {
        "type": "object",
        "properties": {
          "label": {
            "type": "string",
            "nullable": true
          },
          "count": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "BillingStatsDto": {
        "type": "object",
        "properties": {
          "byStatus": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/BillingStatCountDto"
            },
            "nullable": true
          },
          "bySignatureMethod": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/BillingStatCountDto"
            },
            "nullable": true
          },
          "sequential": {
            "$ref": "#/components/schemas/BillingStatCountDto"
          },
          "parallel": {
            "$ref": "#/components/schemas/BillingStatCountDto"
          },
          "sobres": {
            "$ref": "#/components/schemas/BillingStatCountDto"
          },
          "individual": {
            "$ref": "#/components/schemas/BillingStatCountDto"
          },
          "processesByPeriod": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/BillingStatBucketDto"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "BillingSummaryDto": {
        "type": "object",
        "properties": {
          "planCode": {
            "type": "string",
            "nullable": true
          },
          "planName": {
            "type": "string",
            "nullable": true
          },
          "maxDocuments": {
            "type": "integer",
            "format": "int32"
          },
          "documentsRemaining": {
            "type": "integer",
            "format": "int32"
          },
          "documentsConsumed": {
            "type": "integer",
            "format": "int32"
          },
          "periodStart": {
            "type": "string",
            "format": "date-time"
          },
          "periodEnd": {
            "type": "string",
            "format": "date-time"
          },
          "purchaseId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "features": {
            "$ref": "#/components/schemas/BillingSummaryFeaturesDto"
          },
          "isUnlimited": {
            "type": "boolean"
          }
        },
        "additionalProperties": false
      },
      "BillingSummaryFeaturesDto": {
        "type": "object",
        "properties": {
          "allowMassSigning": {
            "type": "boolean"
          },
          "allowEmailAuth": {
            "type": "boolean"
          },
          "allowWhatsappAuth": {
            "type": "boolean"
          },
          "allowSmsAuth": {
            "type": "boolean"
          }
        },
        "additionalProperties": false
      },
      "BillingSyncFeatures": {
        "type": "object",
        "properties": {
          "allowMassSigning": {
            "type": "boolean"
          },
          "allowEmailAuth": {
            "type": "boolean"
          },
          "allowWhatsappAuth": {
            "type": "boolean"
          },
          "allowSmsAuth": {
            "type": "boolean"
          }
        },
        "additionalProperties": false
      },
      "BillingSyncRequest": {
        "type": "object",
        "properties": {
          "companyId": {
            "type": "string",
            "format": "uuid"
          },
          "planCode": {
            "type": "string",
            "nullable": true
          },
          "planName": {
            "type": "string",
            "nullable": true
          },
          "maxDocuments": {
            "type": "integer",
            "format": "int32"
          },
          "features": {
            "$ref": "#/components/schemas/BillingSyncFeatures"
          },
          "periodStart": {
            "type": "string",
            "format": "date-time"
          },
          "periodEnd": {
            "type": "string",
            "format": "date-time"
          },
          "purchaseId": {
            "type": "string",
            "format": "uuid"
          },
          "additionalDocuments": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "BolsaPurchaseRequestDto": {
        "type": "object",
        "properties": {
          "quantity": {
            "type": "integer",
            "format": "int32"
          },
          "paymentMethod": {
            "type": "string",
            "nullable": true
          },
          "paymentReference": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "BolsaPurchaseResultDto": {
        "type": "object",
        "properties": {
          "purchaseId": {
            "type": "string",
            "format": "uuid"
          },
          "quantity": {
            "type": "integer",
            "format": "int32"
          },
          "total": {
            "type": "number",
            "format": "double"
          },
          "currency": {
            "type": "string",
            "nullable": true
          },
          "paymentStatus": {
            "type": "string",
            "nullable": true
          },
          "validityStart": {
            "type": "string",
            "format": "date-time"
          },
          "validityEnd": {
            "type": "string",
            "format": "date-time"
          }
        },
        "additionalProperties": false
      },
      "BolsaQuoteDto": {
        "type": "object",
        "properties": {
          "quantity": {
            "type": "integer",
            "format": "int32"
          },
          "pricePerSignature": {
            "type": "number",
            "format": "double"
          },
          "tierLabel": {
            "type": "string",
            "nullable": true
          },
          "subtotal": {
            "type": "number",
            "format": "double"
          },
          "tax": {
            "type": "number",
            "format": "double"
          },
          "total": {
            "type": "number",
            "format": "double"
          },
          "currency": {
            "type": "string",
            "nullable": true
          },
          "validityMonths": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "BuildInfoDto": {
        "type": "object",
        "properties": {
          "serviceId": {
            "type": "string",
            "nullable": true
          },
          "version": {
            "type": "string",
            "nullable": true
          },
          "commitSha": {
            "type": "string",
            "nullable": true
          },
          "buildId": {
            "type": "string",
            "nullable": true
          },
          "buildTime": {
            "type": "string",
            "nullable": true
          },
          "environment": {
            "type": "string",
            "nullable": true
          },
          "commit": {
            "type": "string",
            "nullable": true
          },
          "env": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "BulkCreateSignerContactRequest": {
        "type": "object",
        "properties": {
          "contacts": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/BulkSignerContactItem"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "BulkDownloadRequest": {
        "type": "object",
        "properties": {
          "processIds": {
            "type": "array",
            "items": {
              "type": "string",
              "format": "uuid"
            },
            "nullable": true
          },
          "includeAuditTrail": {
            "type": "boolean"
          },
          "zipName": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "BulkImportRowError": {
        "type": "object",
        "properties": {
          "row": {
            "type": "integer",
            "format": "int32"
          },
          "message": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "BulkImportSignerContactResult": {
        "type": "object",
        "properties": {
          "created": {
            "type": "integer",
            "format": "int32"
          },
          "skipped": {
            "type": "integer",
            "format": "int32"
          },
          "errors": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/BulkImportRowError"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "BulkSignerContactItem": {
        "type": "object",
        "properties": {
          "firstName": {
            "type": "string",
            "nullable": true
          },
          "lastName": {
            "type": "string",
            "nullable": true
          },
          "identificationType": {
            "type": "string",
            "nullable": true
          },
          "identificationNumber": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "phoneNumber": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CallbackOAuthReadDto": {
        "type": "object",
        "properties": {
          "tokenUrl": {
            "type": "string",
            "nullable": true
          },
          "clientId": {
            "type": "string",
            "nullable": true
          },
          "clientSecretMasked": {
            "type": "string",
            "nullable": true
          },
          "grantType": {
            "type": "string",
            "nullable": true
          },
          "scope": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CallbackOAuthWriteDto": {
        "type": "object",
        "properties": {
          "tokenUrl": {
            "type": "string",
            "nullable": true
          },
          "clientId": {
            "type": "string",
            "nullable": true
          },
          "clientSecret": {
            "type": "string",
            "nullable": true
          },
          "scope": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CambiarEmpresaRequest": {
        "type": "object",
        "properties": {
          "companyId": {
            "type": "string",
            "format": "uuid"
          }
        },
        "additionalProperties": false
      },
      "CampaignDraftCommonSignerDto": {
        "type": "object",
        "properties": {
          "slotIndex": {
            "type": "integer",
            "format": "int32"
          },
          "fullName": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "phoneE164": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CampaignDraftDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "draftId": {
            "type": "string",
            "format": "uuid"
          },
          "name": {
            "type": "string",
            "nullable": true
          },
          "variables": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          },
          "status": {
            "type": "string",
            "nullable": true
          },
          "defaultPhoneCountryCode": {
            "type": "string",
            "nullable": true
          },
          "totalItems": {
            "type": "integer",
            "format": "int32"
          },
          "readyCount": {
            "type": "integer",
            "format": "int32"
          },
          "errorCount": {
            "type": "integer",
            "format": "int32"
          },
          "sentCount": {
            "type": "integer",
            "format": "int32"
          },
          "completedCount": {
            "type": "integer",
            "format": "int32"
          },
          "contentHtml": {
            "type": "string",
            "nullable": true
          },
          "fullHtml": {
            "type": "string",
            "nullable": true
          },
          "templateConfigJson": {
            "type": "string",
            "nullable": true
          },
          "positionsJson": {
            "type": "string",
            "nullable": true
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "signersConfigJson": {
            "type": "string",
            "nullable": true
          },
          "rowSignerPosition": {
            "type": "string",
            "nullable": true
          },
          "commonSigners": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CampaignDraftCommonSignerDto"
            },
            "nullable": true
          },
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CampaignDraftItemDto"
            },
            "nullable": true
          },
          "excelFileName": {
            "type": "string",
            "nullable": true
          },
          "excelUploadedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "additionalProperties": false
      },
      "CampaignDraftItemDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "rowNumber": {
            "type": "integer",
            "format": "int32"
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "phoneRaw": {
            "type": "string",
            "nullable": true
          },
          "phoneCountryCode": {
            "type": "string",
            "nullable": true
          },
          "phoneE164": {
            "type": "string",
            "nullable": true
          },
          "fullName": {
            "type": "string",
            "nullable": true
          },
          "data": {
            "type": "object",
            "additionalProperties": {
              "type": "string",
              "nullable": true
            },
            "nullable": true
          },
          "status": {
            "type": "string",
            "nullable": true
          },
          "errorMessage": {
            "type": "string",
            "nullable": true
          },
          "signatureProcessId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "signatureProcessUuid": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "signatureProcessStatus": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CampaignDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "uuid": {
            "type": "string",
            "format": "uuid"
          },
          "templateId": {
            "type": "string",
            "format": "uuid"
          },
          "templateName": {
            "type": "string",
            "nullable": true
          },
          "name": {
            "type": "string",
            "nullable": true
          },
          "description": {
            "type": "string",
            "nullable": true
          },
          "status": {
            "type": "string",
            "nullable": true
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "authenticationMethodCode": {
            "type": "string",
            "nullable": true
          },
          "isSequential": {
            "type": "boolean"
          },
          "deadlineDays": {
            "type": "integer",
            "format": "int32"
          },
          "isSendByEmail": {
            "type": "boolean"
          },
          "isSendByWhatsApp": {
            "type": "boolean"
          },
          "isSendBySms": {
            "type": "boolean"
          },
          "messageEmail": {
            "type": "string",
            "nullable": true
          },
          "totalItems": {
            "type": "integer",
            "format": "int32"
          },
          "sentCount": {
            "type": "integer",
            "format": "int32"
          },
          "completedCount": {
            "type": "integer",
            "format": "int32"
          },
          "failedCount": {
            "type": "integer",
            "format": "int32"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          },
          "signerPresets": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CampaignSignerPresetDto"
            },
            "nullable": true
          },
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CampaignItemDto"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CampaignItemDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "rowNumber": {
            "type": "integer",
            "format": "int32"
          },
          "primaryEmail": {
            "type": "string",
            "nullable": true
          },
          "primaryPhone": {
            "type": "string",
            "nullable": true
          },
          "primaryName": {
            "type": "string",
            "nullable": true
          },
          "data": {
            "type": "object",
            "additionalProperties": {
              "type": "string",
              "nullable": true
            },
            "nullable": true
          },
          "status": {
            "type": "string",
            "nullable": true
          },
          "errorMessage": {
            "type": "string",
            "nullable": true
          },
          "signatureProcessUuid": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "signatureProcessName": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CampaignPreviewDto": {
        "type": "object",
        "properties": {
          "rowNumber": {
            "type": "integer",
            "format": "int32"
          },
          "primaryEmail": {
            "type": "string",
            "nullable": true
          },
          "primaryName": {
            "type": "string",
            "nullable": true
          },
          "renderedHtml": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CampaignRowDto": {
        "type": "object",
        "properties": {
          "primaryEmail": {
            "type": "string",
            "nullable": true
          },
          "primaryPhone": {
            "type": "string",
            "nullable": true
          },
          "primaryName": {
            "type": "string",
            "nullable": true
          },
          "data": {
            "type": "object",
            "additionalProperties": {
              "type": "string"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CampaignSignaturePositionItem": {
        "type": "object",
        "properties": {
          "signerEmail": {
            "type": "string",
            "nullable": true
          },
          "fieldType": {
            "type": "string",
            "nullable": true
          },
          "label": {
            "type": "string",
            "nullable": true
          },
          "page": {
            "type": "integer",
            "format": "int32"
          },
          "xPct": {
            "type": "number",
            "format": "double"
          },
          "yPct": {
            "type": "number",
            "format": "double"
          },
          "widthPx": {
            "type": "number",
            "format": "double"
          },
          "heightPx": {
            "type": "number",
            "format": "double"
          }
        },
        "additionalProperties": false
      },
      "CampaignSignerConfigItem": {
        "type": "object",
        "properties": {
          "signerId": {
            "type": "string",
            "nullable": true
          },
          "label": {
            "type": "string",
            "nullable": true
          },
          "mode": {
            "type": "string",
            "nullable": true
          },
          "fixedEmail": {
            "type": "string",
            "nullable": true
          },
          "fixedPhone": {
            "type": "string",
            "nullable": true
          },
          "fixedName": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CampaignSignerPresetDto": {
        "type": "object",
        "properties": {
          "signingOrder": {
            "type": "integer",
            "format": "int32"
          },
          "name": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "phone": {
            "type": "string",
            "nullable": true
          },
          "role": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CanalesV1Request": {
        "type": "object",
        "properties": {
          "correo": {
            "type": "boolean"
          },
          "whatsApp": {
            "type": "boolean"
          },
          "sms": {
            "type": "boolean"
          }
        },
        "additionalProperties": false
      },
      "CasillaV1": {
        "type": "object",
        "properties": {
          "clave": {
            "type": "string",
            "nullable": true
          },
          "rol": {
            "type": "string",
            "nullable": true
          },
          "etiqueta": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CerrarPagareRequest": {
        "type": "object",
        "properties": {
          "motivo": {
            "type": "string",
            "nullable": true
          },
          "observacion": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CierreV1": {
        "type": "object",
        "properties": {
          "en": {
            "type": "string",
            "format": "date-time"
          },
          "motivo": {
            "type": "string",
            "nullable": true
          },
          "observacion": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CierreV1Request": {
        "type": "object",
        "properties": {
          "motivo": {
            "type": "string",
            "nullable": true
          },
          "observacion": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ColumnaV1": {
        "type": "object",
        "properties": {
          "clave": {
            "type": "string",
            "nullable": true
          },
          "etiqueta": {
            "type": "string",
            "nullable": true
          },
          "tipo": {
            "type": "string",
            "nullable": true
          },
          "obligatorio": {
            "type": "boolean"
          }
        },
        "additionalProperties": false
      },
      "CompatContactInformationDto": {
        "type": "object",
        "properties": {
          "phone": {
            "$ref": "#/components/schemas/CompatPhoneDto"
          },
          "phoneId": {
            "type": "integer",
            "format": "int32"
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "personId": {
            "type": "integer",
            "format": "int32"
          },
          "person": {
            "$ref": "#/components/schemas/CompatPersonDto"
          }
        },
        "additionalProperties": false
      },
      "CompatDocumentDto": {
        "type": "object",
        "properties": {
          "fileName": {
            "type": "string",
            "nullable": true
          },
          "documentTypeId": {
            "type": "integer",
            "format": "int32"
          },
          "base64String": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CompatPersonDto": {
        "type": "object",
        "properties": {
          "firstName": {
            "type": "string",
            "nullable": true
          },
          "secondName": {
            "type": "string",
            "nullable": true
          },
          "firstLastName": {
            "type": "string",
            "nullable": true
          },
          "secondLastName": {
            "type": "string",
            "nullable": true
          },
          "identification": {
            "type": "string",
            "nullable": true
          },
          "identificationTypeId": {
            "type": "integer",
            "format": "int32"
          },
          "typePersonId": {
            "type": "integer",
            "format": "int32"
          },
          "fileNameHandWritten": {
            "type": "string",
            "nullable": true
          },
          "pathHandWritten": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CompatPhoneDto": {
        "type": "object",
        "properties": {
          "indicative": {
            "type": "string",
            "nullable": true
          },
          "number": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CompatSignatureDto": {
        "type": "object",
        "properties": {
          "order": {
            "type": "integer",
            "format": "int32"
          },
          "processId": {
            "type": "integer",
            "format": "int32"
          },
          "authenticationMethodId": {
            "type": "integer",
            "format": "int32"
          },
          "signatoryType": {
            "type": "string",
            "nullable": true
          },
          "contactInformation": {
            "$ref": "#/components/schemas/CompatContactInformationDto"
          }
        },
        "additionalProperties": false
      },
      "ConfiguracionDeEnviosRequest": {
        "type": "object",
        "properties": {
          "canales": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          },
          "recordatorios": {
            "$ref": "#/components/schemas/RecordatoriosDto"
          },
          "tipoFirma": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ConsumptionItemDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "processId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "amount": {
            "type": "integer",
            "format": "int32"
          },
          "description": {
            "type": "string",
            "nullable": true
          },
          "category": {
            "type": "string",
            "nullable": true
          },
          "consumedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "additionalProperties": false
      },
      "ConsumptionItemDtoPagedResult": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/ConsumptionItemDto"
            },
            "nullable": true
          },
          "total": {
            "type": "integer",
            "format": "int32"
          },
          "page": {
            "type": "integer",
            "format": "int32"
          },
          "pageSize": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "CorreccionRequest": {
        "type": "object",
        "properties": {
          "rol": {
            "type": "string",
            "nullable": true
          },
          "correo": {
            "type": "string",
            "nullable": true
          },
          "celular": {
            "type": "string",
            "nullable": true
          },
          "canales": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CrearProcesoDesdePlantillaRequest": {
        "type": "object",
        "properties": {
          "deudor": {
            "$ref": "#/components/schemas/ProcessSignerDto"
          },
          "processName": {
            "type": "string",
            "nullable": true
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "authenticationMethodCode": {
            "type": "string",
            "nullable": true
          },
          "isSendByEmail": {
            "type": "boolean"
          },
          "firmantes": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/FirmantePagareRequest"
            },
            "nullable": true
          },
          "envio": {
            "$ref": "#/components/schemas/OpcionesDeEnvioPagare"
          },
          "envioResuelto": {
            "$ref": "#/components/schemas/OpcionesDeEnvioPagare"
          }
        },
        "additionalProperties": false
      },
      "CreateByDocumentsCompatRequest": {
        "type": "object",
        "properties": {
          "processTypeId": {
            "type": "integer",
            "format": "int32"
          },
          "balanceTypeId": {
            "type": "integer",
            "format": "int32"
          },
          "signatureMethodId": {
            "type": "integer",
            "format": "int32"
          },
          "isHandWritten": {
            "type": "boolean"
          },
          "isPhotographic": {
            "type": "boolean"
          },
          "isInOrden": {
            "type": "boolean"
          },
          "deadlineDays": {
            "type": "integer",
            "format": "int32"
          },
          "signatures": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CompatSignatureDto"
            },
            "nullable": true
          },
          "documents": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CompatDocumentDto"
            },
            "nullable": true
          },
          "callback": {
            "type": "string",
            "nullable": true
          },
          "subjectEmail": {
            "type": "string",
            "nullable": true
          },
          "messageEmail": {
            "type": "string",
            "nullable": true
          },
          "copyEmails": {
            "type": "string",
            "nullable": true
          },
          "isSendByWhatsApp": {
            "type": "boolean"
          },
          "isSendBySms": {
            "type": "boolean"
          },
          "requestId": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CreateCampaignRequest": {
        "type": "object",
        "properties": {
          "templateId": {
            "type": "string",
            "format": "uuid"
          },
          "name": {
            "type": "string",
            "nullable": true
          },
          "description": {
            "type": "string",
            "nullable": true
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "authenticationMethodCode": {
            "type": "string",
            "nullable": true
          },
          "isSequential": {
            "type": "boolean"
          },
          "deadlineDays": {
            "type": "integer",
            "format": "int32"
          },
          "isSendByEmail": {
            "type": "boolean"
          },
          "isSendByWhatsApp": {
            "type": "boolean"
          },
          "isSendBySms": {
            "type": "boolean"
          },
          "messageEmail": {
            "type": "string",
            "nullable": true
          },
          "signerPresets": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CampaignSignerPresetDto"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CreateCompanyUserRequest": {
        "required": ["email", "firstName", "lastName"],
        "type": "object",
        "properties": {
          "email": {
            "maxLength": 256,
            "minLength": 1,
            "type": "string",
            "format": "email"
          },
          "firstName": {
            "maxLength": 100,
            "minLength": 1,
            "type": "string"
          },
          "lastName": {
            "maxLength": 100,
            "minLength": 1,
            "type": "string"
          },
          "identification": {
            "maxLength": 50,
            "type": "string",
            "nullable": true
          },
          "roleCode": {
            "maxLength": 50,
            "type": "string",
            "nullable": true
          },
          "identificationTypeId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "segmentId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "countryCodeId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "phoneNumber": {
            "maxLength": 50,
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CreateEnvelopeRequest": {
        "required": ["name"],
        "type": "object",
        "properties": {
          "name": {
            "maxLength": 120,
            "minLength": 1,
            "type": "string"
          },
          "description": {
            "maxLength": 500,
            "type": "string",
            "nullable": true
          },
          "processIds": {
            "type": "array",
            "items": {
              "type": "string",
              "format": "uuid"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CreateSignatureProcessRequest": {
        "type": "object",
        "properties": {
          "processName": {
            "type": "string",
            "nullable": true
          },
          "processDescription": {
            "type": "string",
            "nullable": true
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "authenticationMethodCode": {
            "type": "string",
            "nullable": true
          },
          "isSequential": {
            "type": "boolean"
          },
          "isSobre": {
            "type": "boolean"
          },
          "sourceDocumentsCount": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "deadlineDays": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "isHandWritten": {
            "type": "boolean"
          },
          "isPhotographic": {
            "type": "boolean"
          },
          "requiresPhotographicEvidence": {
            "type": "boolean"
          },
          "isSendByEmail": {
            "type": "boolean"
          },
          "isSendByWhatsApp": {
            "type": "boolean"
          },
          "isSendBySms": {
            "type": "boolean"
          },
          "reminderEnabled": {
            "type": "boolean"
          },
          "reminderIntervalDays": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "reminderMessage": {
            "type": "string",
            "nullable": true
          },
          "messageEmail": {
            "type": "string",
            "nullable": true
          },
          "templateId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "base64Document": {
            "type": "string",
            "nullable": true
          },
          "documentFileName": {
            "type": "string",
            "nullable": true
          },
          "signers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/ProcessSignerDto"
            },
            "nullable": true
          },
          "fieldPlacements": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/SignatureFieldPlacementRequest"
            },
            "nullable": true
          },
          "ccEmails": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          },
          "externalReference": {
            "type": "string",
            "nullable": true
          },
          "documents": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/ProcessDocumentInput"
            },
            "nullable": true
          },
          "callbackUrl": {
            "type": "string",
            "nullable": true
          },
          "callbackSecret": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CreateSignerContactRequest": {
        "type": "object",
        "properties": {
          "firstName": {
            "type": "string",
            "nullable": true
          },
          "lastName": {
            "type": "string",
            "nullable": true
          },
          "identificationType": {
            "type": "string",
            "nullable": true
          },
          "identificationNumber": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "phoneNumber": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "CreateTemplateRequest": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "nullable": true
          },
          "description": {
            "type": "string",
            "nullable": true
          },
          "signatureType": {
            "type": "string",
            "nullable": true
          },
          "signatureFlow": {
            "type": "string",
            "nullable": true
          },
          "signersTemplate": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/SignerTemplateDto"
            },
            "nullable": true
          },
          "html": {
            "type": "string",
            "nullable": true
          },
          "schema": {
            "type": "string",
            "nullable": true
          },
          "base64Pdf": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "DatosRequest": {
        "type": "object",
        "properties": {
          "datos": {
            "type": "object",
            "additionalProperties": {
              "type": "string",
              "nullable": true
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "DeclineSignatureRequest": {
        "type": "object",
        "properties": {
          "email": {
            "type": "string",
            "nullable": true
          },
          "reason": {
            "type": "string",
            "nullable": true
          },
          "ipAddress": {
            "type": "string",
            "nullable": true
          },
          "userAgent": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "DefinirSobreRequest": {
        "type": "object",
        "properties": {
          "codigo": {
            "type": "string",
            "nullable": true
          },
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "plantillas": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "DiligenciableColumnDto": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string",
            "nullable": true
          },
          "label": {
            "type": "string",
            "nullable": true
          },
          "type": {
            "$ref": "#/components/schemas/DiligenciableFieldType"
          },
          "xPct": {
            "type": "number",
            "format": "double"
          },
          "widthPx": {
            "type": "number",
            "format": "double"
          },
          "required": {
            "type": "boolean"
          }
        },
        "additionalProperties": false
      },
      "DiligenciableFieldDto": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string",
            "nullable": true
          },
          "label": {
            "type": "string",
            "nullable": true
          },
          "type": {
            "$ref": "#/components/schemas/DiligenciableFieldType"
          },
          "page": {
            "type": "integer",
            "format": "int32"
          },
          "xPct": {
            "type": "number",
            "format": "double"
          },
          "yPct": {
            "type": "number",
            "format": "double"
          },
          "widthPx": {
            "type": "number",
            "format": "double"
          },
          "heightPx": {
            "type": "number",
            "format": "double"
          },
          "required": {
            "type": "boolean"
          },
          "maxLength": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "DiligenciableFieldType": {
        "enum": [0, 1, 2, 3],
        "type": "integer",
        "format": "int32"
      },
      "DiligenciableFieldsConfig": {
        "type": "object",
        "properties": {
          "fields": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/DiligenciableFieldDto"
            },
            "nullable": true
          },
          "tables": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/DiligenciableTableDto"
            },
            "nullable": true
          },
          "deudorSignature": {
            "$ref": "#/components/schemas/DiligenciableSignaturePlacement"
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "firmantes": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/DiligenciableSignerSlot"
            },
            "nullable": true
          },
          "campoValor": {
            "type": "string",
            "nullable": true
          },
          "campoVencimiento": {
            "type": "string",
            "nullable": true
          },
          "resolvedSignatureMethod": {
            "type": "string",
            "nullable": true,
            "readOnly": true
          },
          "resolvedSignerSlots": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/DiligenciableSignerSlot"
            },
            "nullable": true,
            "readOnly": true
          },
          "isValid": {
            "type": "boolean",
            "readOnly": true
          }
        },
        "additionalProperties": false
      },
      "DiligenciableSignaturePlacement": {
        "type": "object",
        "properties": {
          "page": {
            "type": "integer",
            "format": "int32"
          },
          "xPct": {
            "type": "number",
            "format": "double"
          },
          "yPct": {
            "type": "number",
            "format": "double"
          },
          "widthPx": {
            "type": "number",
            "format": "double"
          },
          "heightPx": {
            "type": "number",
            "format": "double"
          }
        },
        "additionalProperties": false
      },
      "DiligenciableSignerSlot": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string",
            "nullable": true
          },
          "rol": {
            "type": "string",
            "nullable": true
          },
          "label": {
            "type": "string",
            "nullable": true
          },
          "page": {
            "type": "integer",
            "format": "int32"
          },
          "xPct": {
            "type": "number",
            "format": "double"
          },
          "yPct": {
            "type": "number",
            "format": "double"
          },
          "widthPx": {
            "type": "number",
            "format": "double"
          },
          "heightPx": {
            "type": "number",
            "format": "double"
          }
        },
        "additionalProperties": false
      },
      "DiligenciableTableDto": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string",
            "nullable": true
          },
          "label": {
            "type": "string",
            "nullable": true
          },
          "page": {
            "type": "integer",
            "format": "int32"
          },
          "firstRowYPct": {
            "type": "number",
            "format": "double"
          },
          "rowHeightPct": {
            "type": "number",
            "format": "double"
          },
          "heightPx": {
            "type": "number",
            "format": "double"
          },
          "maxRows": {
            "type": "integer",
            "format": "int32"
          },
          "columns": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/DiligenciableColumnDto"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "DiligenciarDocumentoRequest": {
        "type": "object",
        "properties": {
          "fields": {
            "type": "object",
            "additionalProperties": {
              "type": "string"
            },
            "nullable": true
          },
          "tables": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/DiligenciarTablaRequest"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "DiligenciarTablaRequest": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string",
            "nullable": true
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": {
                "type": "string"
              }
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "DocumentTemplateConfig": {
        "type": "object",
        "properties": {
          "showHeader": {
            "type": "boolean"
          },
          "headerSeparator": {
            "type": "boolean"
          },
          "headerInsetCm": {
            "type": "number",
            "format": "double"
          },
          "logoBase64": {
            "type": "string",
            "nullable": true
          },
          "logoWidth": {
            "type": "number",
            "format": "double"
          },
          "logoRotation": {
            "type": "number",
            "format": "double"
          },
          "logoX": {
            "type": "number",
            "format": "double"
          },
          "logoY": {
            "type": "number",
            "format": "double"
          },
          "brandText": {
            "type": "string",
            "nullable": true
          },
          "brandFontSize": {
            "type": "number",
            "format": "double"
          },
          "brandBold": {
            "type": "boolean"
          },
          "brandColor": {
            "type": "string",
            "nullable": true
          },
          "brandX": {
            "type": "number",
            "format": "double"
          },
          "brandY": {
            "type": "number",
            "format": "double"
          },
          "docCode": {
            "type": "string",
            "nullable": true
          },
          "docDate": {
            "type": "string",
            "nullable": true
          },
          "docClassification": {
            "type": "string",
            "nullable": true
          },
          "metaX": {
            "type": "number",
            "format": "double"
          },
          "metaY": {
            "type": "number",
            "format": "double"
          },
          "fontFamily": {
            "type": "string",
            "nullable": true
          },
          "marginTop": {
            "type": "number",
            "format": "double"
          },
          "marginRight": {
            "type": "number",
            "format": "double"
          },
          "marginBottom": {
            "type": "number",
            "format": "double"
          },
          "marginLeft": {
            "type": "number",
            "format": "double"
          },
          "showFooter": {
            "type": "boolean"
          },
          "footerText": {
            "type": "string",
            "nullable": true
          },
          "footerTextX": {
            "type": "number",
            "format": "double"
          },
          "footerTextY": {
            "type": "number",
            "format": "double"
          },
          "socialLinkedIn": {
            "type": "string",
            "nullable": true
          },
          "socialFacebook": {
            "type": "string",
            "nullable": true
          },
          "socialInstagram": {
            "type": "string",
            "nullable": true
          },
          "footerLogoBase64": {
            "type": "string",
            "nullable": true
          },
          "footerLogoWidth": {
            "type": "number",
            "format": "double"
          },
          "footerLogoRotation": {
            "type": "number",
            "format": "double"
          },
          "footerLogoX": {
            "type": "number",
            "format": "double"
          },
          "footerLogoY": {
            "type": "number",
            "format": "double"
          },
          "sigBase64": {
            "type": "string",
            "nullable": true
          },
          "sigWidth": {
            "type": "number",
            "format": "double"
          },
          "sigRotation": {
            "type": "number",
            "format": "double"
          },
          "sigX": {
            "type": "number",
            "format": "double"
          },
          "sigY": {
            "type": "number",
            "format": "double"
          },
          "floatingImages": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/FloatingImageItem"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "EdicionRequest": {
        "type": "object",
        "properties": {
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "venceEl": {
            "type": "string",
            "format": "date",
            "nullable": true
          },
          "firmantes": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/FirmanteEdicionDto"
            },
            "nullable": true
          },
          "recordatorios": {
            "$ref": "#/components/schemas/RecordatoriosDto"
          },
          "tipoFirma": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "EmisionDePagareV1Request": {
        "type": "object",
        "properties": {
          "formatoId": {
            "type": "string",
            "format": "uuid"
          },
          "referencia": {
            "type": "string",
            "nullable": true
          },
          "firmantes": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/FirmanteV1Request"
            },
            "nullable": true
          },
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "enviarPorCorreo": {
            "type": "boolean"
          },
          "envio": {
            "$ref": "#/components/schemas/EnvioV1Request"
          }
        },
        "additionalProperties": false
      },
      "EmpresaConfigResponse": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "nit": {
            "type": "string",
            "nullable": true
          },
          "verificationCodeNit": {
            "type": "string",
            "nullable": true
          },
          "name": {
            "type": "string",
            "nullable": true
          },
          "legalName": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "mobileNumber": {
            "type": "string",
            "nullable": true
          },
          "phone": {
            "type": "string",
            "nullable": true
          },
          "address": {
            "type": "string",
            "nullable": true
          },
          "city": {
            "type": "string",
            "nullable": true
          },
          "country": {
            "type": "string",
            "nullable": true
          },
          "brandColor": {
            "type": "string",
            "nullable": true
          },
          "requireRepresentativeSignature": {
            "type": "boolean"
          },
          "lowBalanceThreshold": {
            "type": "integer",
            "format": "int32"
          },
          "customization": {
            "$ref": "#/components/schemas/EmpresaCustomizationDto"
          }
        },
        "additionalProperties": false
      },
      "EmpresaCustomizationDto": {
        "type": "object",
        "properties": {
          "aliasApp": {
            "type": "string",
            "nullable": true
          },
          "aliasCall": {
            "type": "string",
            "nullable": true
          },
          "tagLine": {
            "type": "string",
            "nullable": true
          },
          "logoUrl": {
            "type": "string",
            "nullable": true
          },
          "logoBase64": {
            "type": "string",
            "nullable": true
          },
          "primaryColor": {
            "type": "string",
            "nullable": true
          },
          "secondaryColor": {
            "type": "string",
            "nullable": true
          },
          "accentColor": {
            "type": "string",
            "nullable": true
          },
          "welcomeMessage": {
            "type": "string",
            "nullable": true
          },
          "senderEmail": {
            "type": "string",
            "nullable": true
          },
          "senderName": {
            "type": "string",
            "nullable": true
          },
          "emailFooter": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "EmpresaStatsItem": {
        "type": "object",
        "properties": {
          "companyId": {
            "type": "string",
            "format": "uuid"
          },
          "planCode": {
            "type": "string",
            "nullable": true
          },
          "planName": {
            "type": "string",
            "nullable": true
          },
          "planStartDate": {
            "type": "string",
            "format": "date-time"
          },
          "planEndDate": {
            "type": "string",
            "format": "date-time"
          },
          "maxDocuments": {
            "type": "integer",
            "format": "int32"
          },
          "documentsUsed": {
            "type": "integer",
            "format": "int32"
          },
          "documentsRemaining": {
            "type": "integer",
            "format": "int32"
          },
          "periodTotal": {
            "type": "integer",
            "format": "int32"
          },
          "periodCompleted": {
            "type": "integer",
            "format": "int32"
          },
          "periodDeclined": {
            "type": "integer",
            "format": "int32"
          },
          "periodCancelled": {
            "type": "integer",
            "format": "int32"
          },
          "periodInProgress": {
            "type": "integer",
            "format": "int32"
          },
          "planValue": {
            "type": "number",
            "format": "double"
          },
          "currency": {
            "type": "string",
            "nullable": true
          },
          "reloadCount": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "EnvelopeDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "uuid": {
            "type": "string",
            "format": "uuid"
          },
          "name": {
            "type": "string",
            "nullable": true
          },
          "description": {
            "type": "string",
            "nullable": true
          },
          "state": {
            "type": "string",
            "nullable": true
          },
          "processesCount": {
            "type": "integer",
            "format": "int32"
          },
          "createdAt": {
            "type": "string",
            "nullable": true
          },
          "processes": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/EnvelopeProcessDto"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "EnvelopeProcessDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "processName": {
            "type": "string",
            "nullable": true
          },
          "status": {
            "type": "string",
            "nullable": true
          },
          "signersCount": {
            "type": "integer",
            "format": "int32"
          },
          "createdAt": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "EnvioV1Request": {
        "type": "object",
        "properties": {
          "canales": {
            "$ref": "#/components/schemas/CanalesV1Request"
          },
          "verificacion": {
            "type": "string",
            "nullable": true
          },
          "plazoDias": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "recordatorios": {
            "$ref": "#/components/schemas/RecordatoriosV1Request"
          },
          "copias": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          },
          "mensaje": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "EspacioV1": {
        "type": "object",
        "properties": {
          "clave": {
            "type": "string",
            "nullable": true
          },
          "etiqueta": {
            "type": "string",
            "nullable": true
          },
          "tipo": {
            "type": "string",
            "nullable": true
          },
          "obligatorio": {
            "type": "boolean"
          },
          "largoMaximo": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ExcelRowError": {
        "type": "object",
        "properties": {
          "row": {
            "type": "integer",
            "format": "int32"
          },
          "column": {
            "type": "string",
            "nullable": true
          },
          "message": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ExtendSignatureProcessRequest": {
        "required": ["additionalDays"],
        "type": "object",
        "properties": {
          "additionalDays": {
            "maximum": 365,
            "minimum": 1,
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "FirmanteEdicionDto": {
        "type": "object",
        "properties": {
          "rol": {
            "type": "string",
            "nullable": true
          },
          "nombre": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "FirmantePagareRequest": {
        "type": "object",
        "properties": {
          "casilla": {
            "type": "string",
            "nullable": true
          },
          "firmante": {
            "$ref": "#/components/schemas/ProcessSignerDto"
          }
        },
        "additionalProperties": false
      },
      "FirmantePlantillaDto": {
        "type": "object",
        "properties": {
          "rol": {
            "type": "string",
            "nullable": true
          },
          "origen": {
            "type": "string",
            "nullable": true
          },
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "correo": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "FirmanteV1": {
        "type": "object",
        "properties": {
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "correo": {
            "type": "string",
            "nullable": true
          },
          "rol": {
            "type": "string",
            "nullable": true
          },
          "firmo": {
            "type": "boolean"
          },
          "firmadoEn": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "tipoDocumento": {
            "type": "string",
            "nullable": true
          },
          "documento": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "FirmanteV1Request": {
        "type": "object",
        "properties": {
          "casilla": {
            "type": "string",
            "nullable": true
          },
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "correo": {
            "type": "string",
            "nullable": true
          },
          "apellido": {
            "type": "string",
            "nullable": true
          },
          "documento": {
            "type": "string",
            "nullable": true
          },
          "celular": {
            "type": "string",
            "nullable": true
          },
          "tipoDocumento": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "FirmarRequest": {
        "type": "object",
        "properties": {
          "codigo": {
            "type": "string",
            "nullable": true
          },
          "aceptaTerminos": {
            "type": "boolean"
          },
          "versionTerminos": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "FloatingImageItem": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "nullable": true
          },
          "base64": {
            "type": "string",
            "nullable": true
          },
          "x": {
            "type": "number",
            "format": "double"
          },
          "y": {
            "type": "number",
            "format": "double"
          },
          "width": {
            "type": "number",
            "format": "double"
          },
          "rotation": {
            "type": "number",
            "format": "double"
          }
        },
        "additionalProperties": false
      },
      "FormatoV1": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "metodoFirma": {
            "type": "string",
            "nullable": true
          },
          "casillas": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CasillaV1"
            },
            "nullable": true
          },
          "espacios": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/EspacioV1"
            },
            "nullable": true
          },
          "tablas": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/TablaDeFormatoV1"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "FormatoV1Resumen": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "nombre": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "GUAliadoClienteItem": {
        "type": "object",
        "properties": {
          "companyId": {
            "type": "string",
            "format": "uuid"
          },
          "nit": {
            "type": "string",
            "nullable": true
          },
          "razonSocial": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "GUAliadoReportItem": {
        "type": "object",
        "properties": {
          "alieDocumento": {
            "type": "string",
            "nullable": true
          },
          "alieRazonSocial": {
            "type": "string",
            "nullable": true
          },
          "precioDocumento": {
            "type": "number",
            "format": "double"
          },
          "clientes": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/GUAliadoClienteItem"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "GUCompanySnapshotItem": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "nit": {
            "type": "string",
            "nullable": true
          },
          "name": {
            "type": "string",
            "nullable": true
          },
          "allyNit": {
            "type": "string",
            "nullable": true
          },
          "isActive": {
            "type": "boolean"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "telefono": {
            "type": "string",
            "nullable": true
          },
          "totalUsuarios": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "GuardarDiligenciablePlantillaRequest": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "nullable": true
          },
          "base64Pdf": {
            "type": "string",
            "nullable": true
          },
          "config": {
            "$ref": "#/components/schemas/DiligenciableFieldsConfig"
          }
        },
        "additionalProperties": false
      },
      "GuardarIntegracionRequest": {
        "type": "object",
        "properties": {
          "urlWebhook": {
            "type": "string",
            "nullable": true
          },
          "eventos": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "InyectarCamposRequest": {
        "type": "object",
        "properties": {
          "base64Pdf": {
            "type": "string",
            "nullable": true
          },
          "config": {
            "$ref": "#/components/schemas/DiligenciableFieldsConfig"
          }
        },
        "additionalProperties": false
      },
      "LlenadoV1": {
        "type": "object",
        "properties": {
          "en": {
            "type": "string",
            "format": "date-time"
          },
          "huellaEnBlanco": {
            "type": "string",
            "nullable": true
          },
          "campos": {
            "type": "object",
            "additionalProperties": {
              "type": "string"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "LlenadoV1Request": {
        "type": "object",
        "properties": {
          "campos": {
            "type": "object",
            "additionalProperties": {
              "type": "string"
            },
            "nullable": true
          },
          "tablas": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/TablaLlenadaV1Request"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ModulosActivos": {
        "type": "object",
        "properties": {
          "sobres": {
            "type": "boolean"
          },
          "pagares": {
            "type": "boolean"
          }
        },
        "additionalProperties": false
      },
      "OpcionesDeEnvioPagare": {
        "type": "object",
        "properties": {
          "porCorreo": {
            "type": "boolean"
          },
          "porWhatsApp": {
            "type": "boolean"
          },
          "porSms": {
            "type": "boolean"
          },
          "verificacion": {
            "type": "string",
            "nullable": true
          },
          "plazoDias": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "recordatorios": {
            "$ref": "#/components/schemas/RecordatoriosDePagare"
          },
          "copias": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          },
          "mensaje": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "PagareDetalleV1": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "numero": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "referencia": {
            "type": "string",
            "nullable": true
          },
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "formatoId": {
            "type": "string",
            "format": "uuid"
          },
          "formatoNombre": {
            "type": "string",
            "nullable": true
          },
          "estado": {
            "type": "string",
            "nullable": true
          },
          "creadoEn": {
            "type": "string",
            "format": "date-time"
          },
          "firmadoEn": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "llenadoEn": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "firmantes": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/FirmanteV1"
            },
            "nullable": true
          },
          "metodoFirma": {
            "type": "string",
            "nullable": true
          },
          "huellaVigente": {
            "type": "string",
            "nullable": true
          },
          "llenado": {
            "$ref": "#/components/schemas/LlenadoV1"
          },
          "cierre": {
            "$ref": "#/components/schemas/CierreV1"
          },
          "valor": {
            "type": "string",
            "nullable": true
          },
          "vencimiento": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "PagareV1": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "numero": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "referencia": {
            "type": "string",
            "nullable": true
          },
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "formatoId": {
            "type": "string",
            "format": "uuid"
          },
          "formatoNombre": {
            "type": "string",
            "nullable": true
          },
          "estado": {
            "type": "string",
            "nullable": true
          },
          "creadoEn": {
            "type": "string",
            "format": "date-time"
          },
          "firmadoEn": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "llenadoEn": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "firmantes": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/FirmanteV1"
            },
            "nullable": true
          },
          "valor": {
            "type": "string",
            "nullable": true
          },
          "vencimiento": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "PagareV1PaginaV1": {
        "type": "object",
        "properties": {
          "value": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/PagareV1"
            },
            "nullable": true
          },
          "count": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "PagedSignerContactResponse": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/SignerContactDto"
            },
            "nullable": true
          },
          "totalCount": {
            "type": "integer",
            "format": "int32"
          },
          "pageNumber": {
            "type": "integer",
            "format": "int32"
          },
          "pageSize": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "ParametroDto": {
        "type": "object",
        "properties": {
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "etiqueta": {
            "type": "string",
            "nullable": true
          },
          "tipo": {
            "type": "string",
            "nullable": true
          },
          "requerido": {
            "type": "boolean"
          },
          "rol": {
            "type": "string",
            "nullable": true
          },
          "ancho": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "alto": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "PdfDocumentIssue": {
        "type": "object",
        "properties": {
          "code": {
            "type": "string",
            "nullable": true
          },
          "message": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "PerfilDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "nombreCompleto": {
            "type": "string",
            "nullable": true
          },
          "nombres": {
            "type": "string",
            "nullable": true
          },
          "apellidos": {
            "type": "string",
            "nullable": true
          },
          "tipoIdentificacion": {
            "type": "string",
            "nullable": true
          },
          "identificacion": {
            "type": "string",
            "nullable": true
          },
          "direccion": {
            "type": "string",
            "nullable": true
          },
          "telefono": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "userName": {
            "type": "string",
            "nullable": true
          },
          "personaContacto": {
            "type": "string",
            "nullable": true
          },
          "area": {
            "type": "string",
            "nullable": true
          },
          "cargo": {
            "type": "string",
            "nullable": true
          },
          "fotoUrl": {
            "type": "string",
            "nullable": true
          },
          "dobleFactor": {
            "type": "boolean"
          },
          "nombreEmpresa": {
            "type": "string",
            "nullable": true
          },
          "nitEmpresa": {
            "type": "string",
            "nullable": true
          },
          "emailEmpresa": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "PrevisualizarPlantillaRequest": {
        "type": "object",
        "properties": {
          "contenidoHtml": {
            "type": "string",
            "nullable": true
          },
          "parametros": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/ParametroDto"
            },
            "nullable": true
          },
          "ejemploDatos": {
            "type": "object",
            "additionalProperties": {
              "type": "string",
              "nullable": true
            },
            "nullable": true
          },
          "membrete": {
            "$ref": "#/components/schemas/DocumentTemplateConfig"
          }
        },
        "additionalProperties": false
      },
      "ProblemDetails": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "nullable": true
          },
          "title": {
            "type": "string",
            "nullable": true
          },
          "status": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "detail": {
            "type": "string",
            "nullable": true
          },
          "instance": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": {}
      },
      "ProcessAuditTrailEventDto": {
        "type": "object",
        "properties": {
          "eventCode": {
            "type": "string",
            "nullable": true
          },
          "eventLabel": {
            "type": "string",
            "nullable": true
          },
          "occurredAt": {
            "type": "string",
            "format": "date-time"
          },
          "actorEmail": {
            "type": "string",
            "nullable": true
          },
          "detail": {
            "type": "string",
            "nullable": true
          },
          "hash": {
            "type": "string",
            "nullable": true
          },
          "ipAddress": {
            "type": "string",
            "nullable": true
          },
          "userAgent": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ProcessDocumentDto": {
        "type": "object",
        "properties": {
          "fileName": {
            "type": "string",
            "nullable": true
          },
          "base64String": {
            "type": "string",
            "nullable": true
          },
          "mimeType": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ProcessDocumentInput": {
        "type": "object",
        "properties": {
          "fileName": {
            "type": "string",
            "nullable": true
          },
          "base64String": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ProcessReminderHistoryItemDto": {
        "type": "object",
        "properties": {
          "signatureId": {
            "type": "string",
            "format": "uuid"
          },
          "signerEmail": {
            "type": "string",
            "nullable": true
          },
          "channel": {
            "type": "string",
            "nullable": true
          },
          "sentTo": {
            "type": "string",
            "nullable": true
          },
          "sentAt": {
            "type": "string",
            "format": "date-time"
          },
          "reason": {
            "type": "string",
            "nullable": true
          },
          "triggeredByUserId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ProcessReminderSettingsDto": {
        "type": "object",
        "properties": {
          "enabled": {
            "type": "boolean"
          },
          "intervalDays": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "reminderMessage": {
            "type": "string",
            "nullable": true
          },
          "lastReminderAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "nextReminderAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ProcessSignerDetailDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "firstName": {
            "type": "string",
            "nullable": true
          },
          "lastName": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "phoneNumber": {
            "type": "string",
            "nullable": true
          },
          "status": {
            "type": "string",
            "nullable": true
          },
          "signingOrder": {
            "type": "integer",
            "format": "int32"
          },
          "signatoryType": {
            "type": "string",
            "nullable": true
          },
          "signedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "declinedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "declineReason": {
            "type": "string",
            "nullable": true
          },
          "notificationsSent": {
            "type": "integer",
            "format": "int32"
          },
          "lastNotificationAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "authenticationMethodCode": {
            "type": "string",
            "nullable": true
          },
          "publicToken": {
            "type": "string",
            "nullable": true
          },
          "identification": {
            "type": "string",
            "nullable": true
          },
          "phoneIndicative": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ProcessSignerDto": {
        "type": "object",
        "properties": {
          "firstName": {
            "type": "string",
            "nullable": true
          },
          "lastName": {
            "type": "string",
            "nullable": true
          },
          "identificationTypeCode": {
            "type": "string",
            "nullable": true
          },
          "identificationNumber": {
            "type": "string",
            "nullable": true
          },
          "phoneIndicative": {
            "type": "string",
            "nullable": true
          },
          "phoneNumber": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "signingOrder": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "PublicProcessDetailDto": {
        "type": "object",
        "properties": {
          "uuid": {
            "type": "string",
            "format": "uuid"
          },
          "processName": {
            "type": "string",
            "nullable": true
          },
          "processDescription": {
            "type": "string",
            "nullable": true
          },
          "status": {
            "type": "string",
            "nullable": true
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "isHandWritten": {
            "type": "boolean"
          },
          "appendManuscrita": {
            "type": "boolean"
          },
          "isPhotographic": {
            "type": "boolean"
          },
          "requiresPhotographicEvidence": {
            "type": "boolean"
          },
          "isSequential": {
            "type": "boolean"
          },
          "expiresAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "completedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "signers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/PublicSignerDetailDto"
            },
            "nullable": true
          },
          "fieldPlacements": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/SignatureFieldPlacementDto"
            },
            "nullable": true
          },
          "signatureMethodCode": {
            "type": "string",
            "nullable": true,
            "readOnly": true
          },
          "hashOriginal": {
            "type": "string",
            "nullable": true
          },
          "hashSigned": {
            "type": "string",
            "nullable": true
          },
          "hashAlgorithm": {
            "type": "string",
            "nullable": true
          },
          "hasSignedDocument": {
            "type": "boolean"
          },
          "documentFileName": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "PublicSignerDetailDto": {
        "type": "object",
        "properties": {
          "email": {
            "type": "string",
            "nullable": true
          },
          "firstName": {
            "type": "string",
            "nullable": true
          },
          "lastName": {
            "type": "string",
            "nullable": true
          },
          "status": {
            "type": "string",
            "nullable": true
          },
          "signingOrder": {
            "type": "integer",
            "format": "int32"
          },
          "signedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "declinedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "requiresOtp": {
            "type": "boolean"
          },
          "authenticationMethodCode": {
            "type": "string",
            "nullable": true
          },
          "hasSelfieEvidence": {
            "type": "boolean"
          },
          "hasDocumentEvidence": {
            "type": "boolean"
          },
          "phoneMasked": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "RecordatoriosDePagare": {
        "type": "object",
        "properties": {
          "cadaDias": {
            "type": "integer",
            "format": "int32"
          },
          "mensaje": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "RecordatoriosDto": {
        "type": "object",
        "properties": {
          "activos": {
            "type": "boolean",
            "nullable": true
          },
          "cadaDias": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "mensaje": {
            "type": "string",
            "nullable": true
          },
          "estanActivos": {
            "type": "boolean",
            "readOnly": true
          }
        },
        "additionalProperties": false
      },
      "RecordatoriosV1Request": {
        "type": "object",
        "properties": {
          "cadaDias": {
            "type": "integer",
            "format": "int32"
          },
          "mensaje": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ReenvioRequest": {
        "type": "object",
        "properties": {
          "rol": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "RefreshRequest": {
        "type": "object",
        "properties": {
          "refreshToken": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "RegistrarPlantillaRequest": {
        "type": "object",
        "properties": {
          "codigo": {
            "type": "string",
            "nullable": true
          },
          "nombre": {
            "type": "string",
            "nullable": true
          },
          "categoria": {
            "type": "string",
            "nullable": true
          },
          "contenidoHtml": {
            "type": "string",
            "nullable": true
          },
          "parametros": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/ParametroDto"
            },
            "nullable": true
          },
          "firmantes": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/FirmantePlantillaDto"
            },
            "nullable": true
          },
          "ejemploDatos": {
            "type": "object",
            "additionalProperties": {
              "type": "string",
              "nullable": true
            },
            "nullable": true
          },
          "membrete": {
            "$ref": "#/components/schemas/DocumentTemplateConfig"
          }
        },
        "additionalProperties": false
      },
      "RenderItemPreviewResponse": {
        "type": "object",
        "properties": {
          "html": {
            "type": "string",
            "nullable": true
          },
          "missingVariables": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          },
          "hasMissingVariables": {
            "type": "boolean",
            "readOnly": true
          }
        },
        "additionalProperties": false
      },
      "RequestPublicOtpRequest": {
        "type": "object",
        "properties": {
          "signerEmail": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "SaveCampaignDraftRequest": {
        "type": "object",
        "properties": {
          "draftId": {
            "type": "string",
            "format": "uuid"
          },
          "name": {
            "type": "string",
            "nullable": true
          },
          "contentHtml": {
            "type": "string",
            "nullable": true
          },
          "variables": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          },
          "defaultPhoneCountryCode": {
            "type": "string",
            "nullable": true
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "signersConfig": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CampaignSignerConfigItem"
            },
            "nullable": true
          },
          "fullHtml": {
            "type": "string",
            "nullable": true
          },
          "templateConfigJson": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "SaveCommonSignersConfigRequest": {
        "type": "object",
        "properties": {
          "rowSignerPosition": {
            "type": "string",
            "nullable": true
          },
          "commonSigners": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CampaignDraftCommonSignerDto"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "SaveSignaturePositionsRequest": {
        "type": "object",
        "properties": {
          "positions": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CampaignSignaturePositionItem"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "SendCampaignDraftRequest": {
        "type": "object",
        "properties": {
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "authenticationMethodCode": {
            "type": "string",
            "nullable": true
          },
          "isSequential": {
            "type": "boolean"
          },
          "isSendByEmail": {
            "type": "boolean"
          },
          "isSendByWhatsApp": {
            "type": "boolean"
          },
          "isSendBySms": {
            "type": "boolean"
          },
          "deadlineDays": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "messageEmail": {
            "type": "string",
            "nullable": true
          },
          "requiresPhotographicEvidence": {
            "type": "boolean"
          },
          "isHandWritten": {
            "type": "boolean"
          }
        },
        "additionalProperties": false
      },
      "SignatureFieldPlacementDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "signerEmail": {
            "type": "string",
            "nullable": true
          },
          "fieldType": {
            "type": "string",
            "nullable": true
          },
          "label": {
            "type": "string",
            "nullable": true
          },
          "page": {
            "type": "integer",
            "format": "int32"
          },
          "xPct": {
            "type": "number",
            "format": "double"
          },
          "yPct": {
            "type": "number",
            "format": "double"
          },
          "widthPx": {
            "type": "number",
            "format": "double"
          },
          "heightPx": {
            "type": "number",
            "format": "double"
          }
        },
        "additionalProperties": false
      },
      "SignatureFieldPlacementRequest": {
        "type": "object",
        "properties": {
          "signerEmail": {
            "type": "string",
            "nullable": true
          },
          "fieldType": {
            "type": "string",
            "nullable": true
          },
          "label": {
            "type": "string",
            "nullable": true
          },
          "page": {
            "type": "integer",
            "format": "int32"
          },
          "xPct": {
            "type": "number",
            "format": "double"
          },
          "yPct": {
            "type": "number",
            "format": "double"
          },
          "widthPx": {
            "type": "number",
            "format": "double"
          },
          "heightPx": {
            "type": "number",
            "format": "double"
          }
        },
        "additionalProperties": false
      },
      "SignatureProcessDetailDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "externalReference": {
            "type": "string",
            "nullable": true
          },
          "processName": {
            "type": "string",
            "nullable": true
          },
          "processDescription": {
            "type": "string",
            "nullable": true
          },
          "status": {
            "type": "string",
            "nullable": true
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "isSequential": {
            "type": "boolean"
          },
          "deadlineDays": {
            "type": "integer",
            "format": "int32"
          },
          "expiresAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "completedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "templateId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "isHandWritten": {
            "type": "boolean"
          },
          "appendManuscrita": {
            "type": "boolean"
          },
          "isPhotographic": {
            "type": "boolean"
          },
          "requiresPhotographicEvidence": {
            "type": "boolean"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "hasDocument": {
            "type": "boolean"
          },
          "hashOriginal": {
            "type": "string",
            "nullable": true
          },
          "hashSigned": {
            "type": "string",
            "nullable": true
          },
          "hashAlgorithm": {
            "type": "string",
            "nullable": true
          },
          "documentFileName": {
            "type": "string",
            "nullable": true
          },
          "reminderSettings": {
            "$ref": "#/components/schemas/ProcessReminderSettingsDto"
          },
          "reminderHistory": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/ProcessReminderHistoryItemDto"
            },
            "nullable": true
          },
          "signers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/ProcessSignerDetailDto"
            },
            "nullable": true
          },
          "auditTrail": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/ProcessAuditTrailEventDto"
            },
            "nullable": true
          },
          "fieldPlacements": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/SignatureFieldPlacementDto"
            },
            "nullable": true
          },
          "ccEmails": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "SignatureProcessDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "externalReference": {
            "type": "string",
            "nullable": true
          },
          "processName": {
            "type": "string",
            "nullable": true
          },
          "processDescription": {
            "type": "string",
            "nullable": true
          },
          "status": {
            "type": "string",
            "nullable": true
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "isSequential": {
            "type": "boolean"
          },
          "isSobre": {
            "type": "boolean"
          },
          "sourceDocumentsCount": {
            "type": "integer",
            "format": "int32"
          },
          "deadlineDays": {
            "type": "integer",
            "format": "int32"
          },
          "signersCount": {
            "type": "integer",
            "format": "int32"
          },
          "expiresAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "templateId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "createdByUserId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "signers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/SignerPreviewDto"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "SignerContactDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "firstName": {
            "type": "string",
            "nullable": true
          },
          "lastName": {
            "type": "string",
            "nullable": true
          },
          "identificationType": {
            "type": "string",
            "nullable": true
          },
          "identificationNumber": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "phoneNumber": {
            "type": "string",
            "nullable": true
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "additionalProperties": false
      },
      "SignerPreviewDto": {
        "type": "object",
        "properties": {
          "order": {
            "type": "integer",
            "format": "int32"
          },
          "fullName": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "identification": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "SignerTemplateDto": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "order": {
            "type": "integer",
            "format": "int32"
          }
        },
        "additionalProperties": false
      },
      "SignerTokenResolutionDto": {
        "type": "object",
        "properties": {
          "state": {
            "type": "string",
            "nullable": true
          },
          "processUuid": {
            "type": "string",
            "format": "uuid"
          },
          "signerEmail": {
            "type": "string",
            "nullable": true
          },
          "signerStatus": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "SsoRequest": {
        "type": "object",
        "properties": {
          "portalSsoToken": {
            "type": "string",
            "nullable": true
          },
          "ssoToken": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "SubmitSignatureRequest": {
        "type": "object",
        "properties": {
          "signerEmail": {
            "type": "string",
            "nullable": true
          },
          "acceptedTerms": {
            "type": "boolean"
          },
          "termsVersion": {
            "type": "string",
            "nullable": true
          },
          "signatureImageBase64": {
            "type": "string",
            "nullable": true
          },
          "initialsImageBase64": {
            "type": "string",
            "nullable": true
          },
          "textFieldImages": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/TextFieldImageRequest"
            },
            "nullable": true
          },
          "selfieEvidenceBase64": {
            "type": "string",
            "nullable": true
          },
          "documentEvidenceBase64": {
            "type": "string",
            "nullable": true
          },
          "otpCode": {
            "type": "string",
            "nullable": true
          },
          "ipAddress": {
            "type": "string",
            "nullable": true
          },
          "userAgent": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "TablaDeFormatoV1": {
        "type": "object",
        "properties": {
          "clave": {
            "type": "string",
            "nullable": true
          },
          "etiqueta": {
            "type": "string",
            "nullable": true
          },
          "filasMaximas": {
            "type": "integer",
            "format": "int32"
          },
          "columnas": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/ColumnaV1"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "TablaLlenadaV1Request": {
        "type": "object",
        "properties": {
          "clave": {
            "type": "string",
            "nullable": true
          },
          "filas": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": {
                "type": "string"
              }
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "TemplateDto": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "companyId": {
            "type": "string",
            "format": "uuid"
          },
          "name": {
            "type": "string",
            "nullable": true
          },
          "description": {
            "type": "string",
            "nullable": true
          },
          "signatureType": {
            "type": "string",
            "nullable": true
          },
          "signatureFlow": {
            "type": "string",
            "nullable": true
          },
          "signersTemplate": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/SignerTemplateDto"
            },
            "nullable": true
          },
          "signersCount": {
            "type": "integer",
            "format": "int32"
          },
          "html": {
            "type": "string",
            "nullable": true
          },
          "schema": {
            "type": "string",
            "nullable": true
          },
          "isActive": {
            "type": "boolean"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          },
          "hasPdf": {
            "type": "boolean"
          }
        },
        "additionalProperties": false
      },
      "TextFieldImageRequest": {
        "type": "object",
        "properties": {
          "fieldId": {
            "type": "string",
            "format": "uuid"
          },
          "imageBase64": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "TextoDeCorreoRequest": {
        "type": "object",
        "properties": {
          "asunto": {
            "type": "string",
            "nullable": true
          },
          "texto": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "TrackPublicLinkOpenedRequest": {
        "type": "object",
        "properties": {
          "signerEmail": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "TrackTycAcceptedRequest": {
        "type": "object",
        "properties": {
          "signerEmail": {
            "type": "string",
            "nullable": true
          },
          "tycVersion": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "UpdateCompanyUserRequest": {
        "type": "object",
        "properties": {
          "firstName": {
            "maxLength": 100,
            "type": "string",
            "nullable": true
          },
          "lastName": {
            "maxLength": 100,
            "type": "string",
            "nullable": true
          },
          "roleCode": {
            "maxLength": 50,
            "type": "string",
            "nullable": true
          },
          "isActive": {
            "type": "boolean",
            "nullable": true
          },
          "identification": {
            "maxLength": 50,
            "type": "string",
            "nullable": true
          },
          "identificationTypeId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "segmentId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "countryCodeId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "phoneNumber": {
            "maxLength": 50,
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "UpdateEnvelopeStateRequest": {
        "required": ["state"],
        "type": "object",
        "properties": {
          "state": {
            "minLength": 1,
            "pattern": "Borrador|Activo|Completado|Cancelado",
            "type": "string"
          }
        },
        "additionalProperties": false
      },
      "UpdateSignatureProcessFieldPlacementDto": {
        "type": "object",
        "properties": {
          "signerEmail": {
            "type": "string",
            "nullable": true
          },
          "fieldType": {
            "type": "string",
            "nullable": true
          },
          "label": {
            "type": "string",
            "nullable": true
          },
          "page": {
            "type": "integer",
            "format": "int32"
          },
          "xPct": {
            "type": "number",
            "format": "double"
          },
          "yPct": {
            "type": "number",
            "format": "double"
          },
          "widthPx": {
            "type": "number",
            "format": "double"
          },
          "heightPx": {
            "type": "number",
            "format": "double"
          }
        },
        "additionalProperties": false
      },
      "UpdateSignatureProcessRequest": {
        "type": "object",
        "properties": {
          "processName": {
            "type": "string",
            "nullable": true
          },
          "processDescription": {
            "type": "string",
            "nullable": true
          },
          "messageEmail": {
            "type": "string",
            "nullable": true
          },
          "deadlineDays": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "ccEmails": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "nullable": true
          },
          "base64Document": {
            "type": "string",
            "nullable": true
          },
          "documentFileName": {
            "type": "string",
            "nullable": true
          },
          "signers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/UpdateSignatureProcessSignerDto"
            },
            "nullable": true
          },
          "fieldPlacements": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/UpdateSignatureProcessFieldPlacementDto"
            },
            "nullable": true
          },
          "signatureMethod": {
            "type": "string",
            "nullable": true
          },
          "isSequential": {
            "type": "boolean",
            "nullable": true
          },
          "isHandWritten": {
            "type": "boolean",
            "nullable": true
          },
          "isPhotographic": {
            "type": "boolean",
            "nullable": true
          },
          "requiresPhotographicEvidence": {
            "type": "boolean",
            "nullable": true
          },
          "authenticationMethodCode": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "UpdateSignatureProcessSignerDto": {
        "type": "object",
        "properties": {
          "email": {
            "type": "string",
            "nullable": true
          },
          "firstName": {
            "type": "string",
            "nullable": true
          },
          "lastName": {
            "type": "string",
            "nullable": true
          },
          "signingOrder": {
            "type": "integer",
            "format": "int32"
          },
          "identificationTypeCode": {
            "type": "string",
            "nullable": true
          },
          "identificationNumber": {
            "type": "string",
            "nullable": true
          },
          "phoneIndicative": {
            "type": "string",
            "nullable": true
          },
          "phoneNumber": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "UpdateSignerContactRequest": {
        "type": "object",
        "properties": {
          "firstName": {
            "type": "string",
            "nullable": true
          },
          "lastName": {
            "type": "string",
            "nullable": true
          },
          "identificationType": {
            "type": "string",
            "nullable": true
          },
          "identificationNumber": {
            "type": "string",
            "nullable": true
          },
          "email": {
            "type": "string",
            "nullable": true
          },
          "phoneNumber": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "UpdateTemplateRequest": {
        "type": "object",
        "properties": {
          "templateId": {
            "type": "string",
            "format": "uuid"
          },
          "name": {
            "type": "string",
            "nullable": true
          },
          "description": {
            "type": "string",
            "nullable": true
          },
          "signersTemplate": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/SignerTemplateDto"
            },
            "nullable": true
          },
          "signatureType": {
            "type": "string",
            "nullable": true
          },
          "signatureFlow": {
            "type": "string",
            "nullable": true
          },
          "html": {
            "type": "string",
            "nullable": true
          },
          "schema": {
            "type": "string",
            "nullable": true
          },
          "base64Pdf": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "UploadCampaignRowsRequest": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CampaignRowDto"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "UploadExcelResponse": {
        "type": "object",
        "properties": {
          "totalRows": {
            "type": "integer",
            "format": "int32"
          },
          "readyCount": {
            "type": "integer",
            "format": "int32"
          },
          "errorCount": {
            "type": "integer",
            "format": "int32"
          },
          "errors": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/ExcelRowError"
            },
            "nullable": true
          },
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/CampaignDraftItemDto"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "UpsertProcessReminderSettingsRequest": {
        "type": "object",
        "properties": {
          "enabled": {
            "type": "boolean"
          },
          "intervalDays": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "reminderMessage": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ValidarCodigoRequest": {
        "type": "object",
        "properties": {
          "codigo": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ValidateDocumentRequest": {
        "type": "object",
        "properties": {
          "base64Document": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ValidateDocumentResult": {
        "type": "object",
        "properties": {
          "isValid": {
            "type": "boolean"
          },
          "issues": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/PdfDocumentIssue"
            },
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ValidatePublicOtpRequest": {
        "type": "object",
        "properties": {
          "signerEmail": {
            "type": "string",
            "nullable": true
          },
          "otpCode": {
            "type": "string",
            "nullable": true
          },
          "ipAddress": {
            "type": "string",
            "nullable": true
          },
          "userAgent": {
            "type": "string",
            "nullable": true
          }
        },
        "additionalProperties": false
      },
      "ValidationProblemDetails": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "nullable": true
          },
          "title": {
            "type": "string",
            "nullable": true
          },
          "status": {
            "type": "integer",
            "format": "int32",
            "nullable": true
          },
          "detail": {
            "type": "string",
            "nullable": true
          },
          "instance": {
            "type": "string",
            "nullable": true
          },
          "errors": {
            "type": "object",
            "additionalProperties": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "nullable": true
          }
        },
        "additionalProperties": {}
      }
    },
    "securitySchemes": {
      "Bearer": {
        "type": "http",
        "description": "Ingrese el token JWT en el formato: Bearer {tu token}",
        "scheme": "Bearer",
        "bearerFormat": "JWT"
      }
    }
  },
  "security": [
    {
      "Bearer": []
    }
  ]
}
```
