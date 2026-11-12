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

| Servicio | Uso | URL demo | URL producción |
|---|---|---|---|
| GU — Usuarios | Token OAuth2, login, refresh | `https://usuarios-demo.kiai.co` | ⚠ Por confirmar (probablemente `https://usuarios.kiai.co`) |
| Firmas | Procesos de firma | `https://firmas-demo.kiai.co` | ⚠ Por confirmar |

Herramientas del entorno demo:

| Recurso | URL |
|---|---|
| Swagger UI — Firma API | `https://firmas-demo.kiai.co/swagger/index.html` |
| Spec OpenAPI 3 (JSON, importable en Postman/Insomnia) | `https://firmas-demo.kiai.co/swagger/v1/swagger.json` |
| Versión del API (público, sin token) | `GET https://firmas-demo.kiai.co/api/BuildInfo` → `{ "version", "commit", "env" }` |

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

| Dato | Descripción |
|---|---|
| Client ID | Identificador público de la integración (formato `kiai_live_...`). |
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

| Método | Ruta | Descripción | Detalle |
|---|---|---|---|
| GET | `/api/SignatureProcess/by-company` | Lista los procesos de la empresa autenticada. | [7.1](#71-listar-procesos) |
| POST | `/api/SignatureProcess/create` | Crea un proceso. El PDF va en el body (`base64Document` o `documents`) o viene de una plantilla (`templateId`). | [7.2](#72-crear-proceso) |
| GET | `/api/SignatureProcess/{id}` | Detalle completo: estado, firmantes, auditoría. | [7.3](#73-consultar-detalle-del-proceso) |
| GET | `/api/SignatureProcess/by-uuid/{uuid}` | Igual que el anterior, usando el UUID público del proceso. | — |
| POST | `/api/SignatureProcess/{id}/send` | Activa un proceso en `DRAFT` y envía las invitaciones. | [7.4](#74-enviar-proceso-draft--in_progress) |
| POST | `/api/SignatureProcess/{id}/cancel` | Cancela un proceso. No aplica si está en `COMPLETED`, `CANCELLED` o `EXPIRED`. | [7.5](#75-cancelar-proceso) |
| POST | `/api/SignatureProcess/{id}/reminders/send` | Envía un recordatorio manual a los firmantes pendientes (además del automático). | — |
| PUT | `/api/SignatureProcess/{id}/reminder-settings` | Configura los recordatorios automáticos. | [7.6](#76-configurar-recordatorios-automáticos) |
| GET | `/api/SignatureProcess/{id}/document` | Documento en Base64: el firmado si existe; si no, el original. | [7.7](#77-descargar-documento-y-certificado-de-auditoría) |
| GET | `/api/SignatureProcess/{id}/document/original` | Solo el PDF original, sin firmas. | [7.7](#77-descargar-documento-y-certificado-de-auditoría) |
| GET | `/api/SignatureProcess/{id}/document/signed` | Solo el PDF firmado (únicamente con `status = COMPLETED`). | [7.7](#77-descargar-documento-y-certificado-de-auditoría) |
| GET | `/api/SignatureProcess/{id}/audit-trail-pdf` | Certificado de auditoría completo como PDF en Base64. | [7.7](#77-descargar-documento-y-certificado-de-auditoría) |

---

## 7. Detalle de endpoints

### 7.1 Listar procesos

```http
GET {API_BASE}/api/SignatureProcess/by-company
Authorization: Bearer <access_token>
```

Parámetros opcionales (query string):

| Parámetro | Descripción |
|---|---|
| `status` | `DRAFT` \| `PENDING` \| `IN_PROGRESS` \| `COMPLETED` \| `DECLINED` \| `EXPIRED` \| `CANCELLED` |
| `search` | Búsqueda por nombre del proceso. |
| `page` | Número de página (default: 1). |
| `pageSize` | Resultados por página (default: 20, máximo: 100). |
| `dateFrom` | Fecha de creación desde (ISO 8601). |
| `dateTo` | Fecha de creación hasta (ISO 8601). |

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

| Estado | Significado | ¿Final? |
|---|---|---|
| `DRAFT` | Creado pero no enviado. Sin invitaciones. | No |
| `PENDING` | Listo para enviar, en cola de procesamiento. | No |
| `IN_PROGRESS` | Invitaciones enviadas; esperando firmas. | No |
| `COMPLETED` | Todos firmaron. Documento firmado disponible. | Sí |
| `DECLINED` | Un firmante rechazó. Proceso detenido. | Sí |
| `EXPIRED` | Venció el plazo `deadlineDays` sin completarse. | Sí |
| `CANCELLED` | Cancelado manualmente por el emisor. | Sí |

### 7.9 Tipos de firmante (`signatoryType`)

| Código | Nombre | ¿Firma? | Descripción |
|---|---|---|---|
| `SIGNER` | Firmante | sí | Firmante principal del documento. |
| `REPRESENTATIVE` | Representante legal | sí | Representante legal de la empresa. |
| `WITNESS` | Testigo | sí | Testigo del proceso de firma. |
| `APPROVER` | Aprobador | sí | Aprobador del documento. |
| `CC` | Copia de cortesía | no | Recibe copia sin firmar. |
| `REVIEWER` | Revisor | no | Revisa el documento sin firmar. |

⚠ **Por confirmar con KIAI:** `signatoryType` aparece en la respuesta del detalle, pero no en los campos de entrada del firmante; no está claro cómo asignarlo al crear el proceso.

---

## 8. Referencia de campos

### 8.1 Body de creación de proceso

`Req.`: **sí** = obligatorio · **no** = opcional · **cond.** = obligatorio según otros campos.

| Campo | Tipo | Req. | Descripción |
|---|---|---|---|
| `processName` | string | sí | Nombre del proceso. Es el asunto del email de invitación y lo ve el firmante en el portal. |
| `processDescription` | string | no | Descripción opcional. |
| `signatureMethod` | enum | sí | `CLICK`: aceptación con clic (recomendado para integraciones). `ADVANCED`: firma digital criptográfica con certificado. `HANDWRITTEN`: firma en una posición específica del PDF (usa `fieldPlacements`). Para trazo manuscrito en canvas usar `isHandWritten: true`. |
| `authenticationMethodCode` | enum | no | Verificación de identidad antes de firmar: `OTP_EMAIL` (default), `OTP_SMS`, `OTP_WHATSAPP`. SMS y WhatsApp requieren `phoneIndicative` + `phoneNumber` en el firmante. |
| `isSequential` | boolean | no | `true`: los firmantes reciben la invitación en orden de `signingOrder` (el siguiente solo cuando el anterior firmó). `false`: todos a la vez. Default: `false`. |
| `deadlineDays` | number | no | Días de plazo; al vencer pasa a `EXPIRED`. Default: 7. Mínimo 1, máximo 365. |
| `isSendByEmail` | boolean | no | `true`: pasa a `IN_PROGRESS` y envía invitaciones por email al crear. `false`: queda en `DRAFT`. Default: `false`. |
| `isSendByWhatsApp` | boolean | no | Enviar invitaciones por WhatsApp al crear. Default: `false`. |
| `isSendBySms` | boolean | no | Enviar invitaciones por SMS al crear. Requiere `phoneIndicative` + `phoneNumber` en cada firmante. Default: `false`. |
| `messageEmail` | string | no | Mensaje personalizado para los firmantes en el email y el portal. |
| `externalReference` | string | no | ID interno propio (p. ej. número de solicitud). Según la fuente, se devuelve en los webhooks y en la consulta, aunque el ejemplo de payload del webhook no lo incluye. Máximo 255 caracteres. |
| `base64Document` | string | cond. | PDF en Base64. Requerido si no se usa `templateId` ni `documents`. Excluyente con `documents`. |
| `documentFileName` | string | no | Nombre del archivo que ve el firmante (con `.pdf`) cuando se usa `base64Document`. Default: `"documento.pdf"`. |
| `documents` | array | cond. | Varios PDF en un proceso; se fusionan en uno en el orden del arreglo. Cada elemento: `{ "fileName": string, "base64String": string }`. Excluyente con `base64Document`. Ver [9](#9-proceso-con-varios-documentos). |
| `templateId` | number | cond. | ID de plantilla. Requerido si no se envía `base64Document` ni `documents`. Ver [10](#10-plantillas). |
| `signers` | array | sí | Firmantes. Mínimo 1. Ver [8.2](#82-objeto-signer). |
| `fieldPlacements` | array | no | Posiciones de los campos en el PDF. Ver [8.3](#83-objeto-fieldplacement). |
| `ccEmails` | array | no | Correos en copia que reciben la invitación. |
| `reminderEnabled` | boolean | no | Activa los recordatorios automáticos a firmantes pendientes. |
| `reminderIntervalDays` | number | no | Frecuencia en días de los recordatorios. Mínimo 1, máximo 30. Requiere `reminderEnabled: true`. |
| `callbackUrl` | string | no | URL propia que recibe un HTTP POST (webhook) en cada cambio de estado del proceso o de un firmante. Ver [11](#11-webhooks). |
| `callbackSecret` | string | no | Secreto HMAC-SHA256 para verificar el webhook. El hash llega en el header `X-Kiai-Signature: sha256=<hmac>`. Requiere `callbackUrl`. |
| `callbackHeaders` | string | no | JSON (como string) con headers adicionales que KIAI envía al `callbackUrl`. Ej: `{"Authorization":"Bearer token"}`. Requiere `callbackUrl`. |
| `isHandWritten` | boolean | no | Firma manuscrita trazada en canvas. Ver [13](#13-firma-avanzada-y-flujo-del-firmante). |
| `requiresPhotographicEvidence` | boolean | no | Exige evidencia fotográfica (selfie) del firmante. Ver [13](#13-firma-avanzada-y-flujo-del-firmante). |

### 8.2 Objeto `signer`

| Campo | Req. | Descripción |
|---|---|---|
| `firstName` | sí | Nombre(s) del firmante. |
| `lastName` | no | Apellido(s) del firmante. |
| `email` | sí | Correo al que se envía la invitación. **Debe ser único dentro del proceso.** |
| `phoneIndicative` | cond. | Indicativo del país, p. ej. `"+57"`. Requerido con `OTP_SMS`, `OTP_WHATSAPP` o `isSendBySms`. |
| `phoneNumber` | cond. | Celular **sin indicativo**, p. ej. `"3216554841"`. Requerido en los mismos casos que `phoneIndicative`. |
| `identificationTypeCode` | no | Tipo de documento de identidad. Ver tabla abajo. |
| `identificationNumber` | no | Número de documento. |
| `signingOrder` | sí | Orden de firma. En procesos paralelos, todos con `1`; en secuenciales, `1, 2, 3…`. |

Valores de `identificationTypeCode`:

| Código | Nombre | País |
|---|---|---|
| `CC` | Cédula de Ciudadanía | CO |
| `CE` | Cédula de Extranjería | CO |
| `NIT` | Número de Identificación Tributaria | CO |
| `TI` | Tarjeta de Identidad | CO |
| `PASSPORT` | Pasaporte | Internacional |
| `DNI` | Documento Nacional de Identidad | Internacional |

KIAI no documenta códigos para PEP ni PPT. Ver [15.2](#152-diferencias-con-la-implementación-actual).

### 8.3 Objeto `fieldPlacement`

Las coordenadas son **porcentaje** del tamaño de la página (independientes de la resolución). El tamaño del campo va en **píxeles** respecto a un renderizado de 1190 px de ancho (A4).

| Campo | Tipo | Req. | Descripción |
|---|---|---|---|
| `signerEmail` | string | sí | Email del firmante; debe coincidir exactamente con uno de `signers`. |
| `fieldType` | string | sí | `SIGNATURE` (firma), `INITIAL` (iniciales), `DATE` (fecha automática al firmar), `TEXT` (texto libre), `CHECKBOX` (casilla). |
| `label` | string | no | Etiqueta visible sobre el campo. |
| `page` | number | sí | Página del PDF, empieza en 1. En procesos con `documents`, página del PDF fusionado. |
| `xPct` | number | sí | Posición horizontal, 0–100 (% desde el borde izquierdo). Ej: `12.5`. |
| `yPct` | number | sí | Posición vertical, 0–100 (% desde el borde superior). Ej: `78.3`. |
| `widthPx` | number | sí | Ancho en píxeles (referencia 1190 px de ancho). |
| `heightPx` | number | sí | Alto en píxeles. |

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
  "signers": [
    { "firstName": "Ana", "email": "ana@empresa.com", "signingOrder": 1 }
  ]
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

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/Template/by-company` | Lista las plantillas activas. |
| POST | `/api/Template/create` | Crea una plantilla (`name`, `description`, `signatureType`, `signatureFlow`, `base64Pdf`, `signersTemplate`, `schema`). |
| PUT | `/api/Template/update` | Actualiza nombre, descripción, firmantes o campos. |
| GET | `/api/Template/{id}/pdf` | PDF de la plantilla en Base64. |
| PATCH | `/api/Template/{id}/toggle-active` | Activa o desactiva la plantilla. |
| DELETE | `/api/Template/{id}` | Borrado lógico. `409` si tiene procesos en curso. |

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

| Evento (`X-Kiai-Event`) | `StatusCode` | Cuándo |
|---|---|---|
| `process.created` | 2 | `POST /create` exitoso (proceso en `DRAFT`). |
| `signer.signed` | 3 | Un firmante firmó; puede haber más pendientes. |
| `signer.declined` | 3 | Un firmante rechazó. |
| `process.completed` | 5 | Todos firmaron; documento firmado disponible. |
| `process.declined` | 4 | Proceso rechazado definitivamente. |
| `process.cancelled` | 4 | `POST /{id}/cancel`. |
| `process.expired` | 4 | Venció `deadlineDays`. |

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

| HTTP | Cuándo | Qué hacer |
|---|---|---|
| 400 | Body faltante, mal formado o campos requeridos vacíos; cancelar un proceso finalizado. | Leer `message` o `errors`. |
| 401 | Token ausente, inválido, expirado o sin claims (empresa/usuario). | Pedir un token nuevo. |
| 403 | Autenticado, pero sin rol suficiente o de otra empresa. | Revisar roles y scopes de la credencial. |
| 404 | El recurso no existe o no pertenece a la empresa (`"Proceso {id} no encontrado."`). | Verificar el ID. |
| 409 | Estado incompatible: proceso ya enviado, conflicto de concurrencia, plantilla con procesos activos. | Releer el recurso y reintentar; usar `code` si viene. |
| 413 | PDF por encima del límite: **50 MB** en procesos y plantillas. | Comprimir o dividir el PDF. |
| 422 | Body válido, pero la operación no aplica (p. ej. OTP incorrecto). | Corregir el flujo. |
| 429 | Límite de peticiones del CloudFront/WAF (no del API); el umbral varía por entorno. | Reintentar con backoff exponencial. |
| 500 | Error interno. | Reintentar con backoff; si persiste, reportar a soporte. |
| 503 | Dependencia caída o no configurada. | Revisar `GET /api/BuildInfo` y reintentar. |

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

| # | Tema | Detalle |
|---|---|---|
| 1 | URLs de producción | La fuente oficial solo muestra el entorno DEMO. Falta confirmar la URL de GU en producción (probablemente `https://usuarios.kiai.co`) y la de Firmas. |
| 2 | Payload del webhook | Hay dos formatos en la fuente oficial: `{ uuid, StatusCode }` (sección Webhooks) y `{ event, data: { processId, processUuid, status } }` (Flujo del firmante). |
| 3 | UUID del webhook → ID del proceso | Un ejemplo usa `by-request-id/{uuid}`; la lista de endpoints solo tiene `by-uuid/{uuid}`. |
| 4 | Reintentos del webhook | No se documenta la política de reintentos ni la respuesta esperada. |
| 5 | `audit-trail-pdf` | Sin ejemplo de respuesta. |
| 6 | `signatoryType` | Aparece en el detalle del firmante, pero no se documenta cómo asignarlo al crear el proceso. |
| 7 | PEP / PPT | `identificationTypeCode` no incluye Permiso Especial de Permanencia ni Permiso por Protección Temporal. |

Resueltos con la fuente oficial del 2026-09-29: vigencia del token (1 hora), significado de los estados (incluido `PENDING`), paginación del listado (arreglo plano, sin total), unidades de `xPct`/`yPct` (porcentaje 0–100), valores de `fieldType`, campos obligatorios del firmante y valores de `identificationTypeCode`, formato general de webhooks, ejemplos de `/send`, `/document` y recordatorios, plantillas y formato de errores.

### 15.2 Diferencias con la implementación actual

Detectadas al contrastar la fuente oficial con el código. **No están corregidas.** El checklist completo, con riesgo y opciones de solución, está en [kiai-cambios-requeridos.md](./kiai-cambios-requeridos.md) (estas dos son K-04 y K-07).

| # | Dónde | Diferencia |
|---|---|---|
| 1 | `server/services/firma/kiai-firmado.mapper.ts` (`TIPO_DOCUMENTO_KIAI`) | Se envía `PA` para pasaporte; el código oficial es `PASSPORT`. También se envían `PEP` y `PPT`, que KIAI no documenta. Como el campo es opcional, lo seguro es enviar `PASSPORT` y omitir los códigos no soportados. |
| 2 | `server/services/api-kiai.ts` (`toKiaiError`) | Lee `message`, `error_description` y `error`, pero no el arreglo `errors` de las validaciones `400`; ante esos errores el mensaje queda genérico. |
