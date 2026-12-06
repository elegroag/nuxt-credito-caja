---
title: "KIAI - Firma"
source: "https://firmas.kiai.co/documentacion"
captured: "2026-12-06T17:23:47.275Z"
---

# Pagarés · API v1

La API de pagarés le permite a su sistema (por ejemplo, el de originación de créditos) **emitir pagarés en blanco con carta de instrucciones**, seguirlos hasta que firmen todos, **llenar los espacios en blanco** cuando corresponda, descargar el PDF vigente y **cerrarlos** como pagados o cancelados. Todo sin entrar al portal.

## Qué necesita antes de empezar

1. **Un formato de pagaré** armado en el portal (_Pagarés → Formatos_): el PDF del pagaré con sus espacios en blanco y las casillas de firma (deudor, codeudores, avalista). La API usa esos formatos; no los crea.
2. **Credenciales de API** con los permisos de pagarés. Vea [Autenticación y permisos](https://firmas.kiai.co/#pagares-01-autenticacion-y-permisos).
3. **Saldo en el plan**: cada pagaré se cobra como **un documento**, cuando firma el último firmante.

## El recorrido de un pagaré

| Paso | Qué hace su sistema                                                                                                                      | Estado del pagaré      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| 1    | Consulta los formatos y elige uno ([Formatos](https://firmas.kiai.co/#pagares-02-formatos))                                              |                        |
| 2    | Emite el pagaré con una persona por casilla ([Emisión](https://firmas.kiai.co/#pagares-03-emision))                                      | `EN_FIRMA`             |
| 3    | Espera a que firmen todos (aviso `pagare.firmado`, [Avisos](https://firmas.kiai.co/#pagares-06-avisos-webhook))                          | `FIRMADO_EN_BLANCO`    |
| 4    | Llena los espacios cuando la carta de instrucciones lo permite ([Llenado y cierre](https://firmas.kiai.co/#pagares-05-llenado-y-cierre)) | `LLENADO`              |
| 5    | Lo cierra cuando el deudor paga, o lo cancela                                                                                            | `PAGADO` / `CANCELADO` |

Si el proceso de firma se rechaza, vence o se cancela antes de que firmen todos, el pagaré queda `ANULADO`.

## Contrato

El contrato completo está en [openapi-v1.yaml](https://firmas.kiai.co/assets/documentacion/pagares/openapi-v1.yaml): ábralo en Swagger Editor o impórtelo en Postman. Ante cualquier diferencia entre esta guía y el contrato, **manda el contrato**.

# 01 · Autenticación y permisos

## Credenciales

La API de pagarés usa las mismas credenciales de servicio (OAuth2 _client credentials_) que el resto de Kiai. Las crea un administrador de su empresa en **Gestión de Usuarios → Integraciones API → Nueva credencial**, eligiendo los permisos de **Pagarés**. El `client_secret` se muestra **una sola vez**: guárdelo como una contraseña, en su gestor de secretos y nunca en el código.

## Pedir el token

```bash
curl -X POST "https://usuarios-demo.kiai.co/api/oauth/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials" \
  -d "client_id=$KIAI_CLIENT_ID" \
  -d "client_secret=$KIAI_CLIENT_SECRET"
```

```json
{
  "access_token": "eyJhbGciOi…",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "pagares.emitir pagares.consultar"
}
```

El token dura **60 minutos**. Cada llamada lo lleva en el encabezado `Authorization: Bearer eyJhbGciOi…`.

## Permisos (scopes)

Van en escalera: cada uno incluye los anteriores.

| Scope               | Permite                                          |
| ------------------- | ------------------------------------------------ |
| `pagares.consultar` | Formatos, pagarés, búsqueda por referencia y PDF |
| `pagares.emitir`    | Lo anterior **y** emitir pagarés                 |
| `pagares.llenar`    | Lo anterior **y** llenar y cerrar pagarés        |

Los permisos de pagarés son propios: una credencial con `firma.enviar` (la de procesos de firma o Sobres) **no** abre la API de pagarés. Llenar un pagaré es escribir el monto de un título valor ya firmado, así que dé `pagares.llenar` solo al sistema que de verdad lo hace.

## Aislamiento

Cada credencial ve solo los pagarés de su empresa. La empresa sale del token: nunca se envía en la petición. Un pagaré de otra empresa responde **404**, igual que si no existiera.

## Ambientes

| Ambiente       | API (`baseUrl`)               | Token                           |
| -------------- | ----------------------------- | ------------------------------- |
| **Pruebas**    | `https://firmas-demo.kiai.co` | `https://usuarios-demo.kiai.co` |
| **Producción** | `https://firmas.kiai.co`      | `https://usuarios.kiai.co`      |

Todas las rutas empiezan por `/api/v1/pagares`. Las credenciales de cada ambiente son **distintas**.

## Formato

- JSON UTF-8, campos en `camelCase`.
- Fechas en ISO 8601 en **UTC** con `Z`.
- Estados en `MAYUSCULA_CON_GUION`: `EN_FIRMA`, `FIRMADO_EN_BLANCO`, `LLENADO`, `ANULADO`, `PAGADO`, `CANCELADO`.
- Todo error es _Problem Details_ (RFC 9457). Vea [Errores](https://firmas.kiai.co/#pagares-07-errores).

# 02 · Formatos

Un formato es el pagaré que su empresa armó en el portal: el PDF con sus **casillas de firma** (a quién hay que enviar al emitir) y sus **espacios en blanco** (lo que se llena después de firmado).

## Listar los formatos

`GET /api/v1/pagares/formatos` · requiere `pagares.consultar`

```json
[{ "id": "0192f3a4-0000-7000-8000-0000000000aa", "nombre": "Pagaré de libranza" }]
```

Sin paginación: una empresa tiene pocos formatos.

## Ver un formato

`GET /api/v1/pagares/formatos/{formatoId}` · requiere `pagares.consultar`

```json
{
  "id": "0192f3a4-0000-7000-8000-0000000000aa",
  "nombre": "Pagaré de libranza",
  "metodoFirma": "ADVANCED",
  "casillas": [
    { "clave": "deudor", "rol": "DEUDOR", "etiqueta": null },
    { "clave": "codeudor_1", "rol": "CODEUDOR", "etiqueta": "Codeudor" }
  ],
  "espacios": [
    {
      "clave": "valor_total",
      "etiqueta": "Valor total",
      "tipo": "MONEDA",
      "obligatorio": true,
      "largoMaximo": null
    },
    {
      "clave": "vencimiento",
      "etiqueta": "Fecha de vencimiento",
      "tipo": "FECHA",
      "obligatorio": true,
      "largoMaximo": null
    }
  ],
  "tablas": []
}
```

- `casillas`: al emitir, mande **una persona por casilla**, usando su `clave`. Siempre hay una de deudor.
- `espacios` y `tablas`: lo que se llena después. El `tipo` dice cómo escribir el valor (`TEXTO`, `NUMERO`, `MONEDA`, `FECHA`).
- `metodoFirma`: `ADVANCED` (certificado y sello de tiempo) o `CLICK` (certificado sin sello de tiempo). Lo define el formato.

# 03 · Emisión

`POST /api/v1/pagares` · requiere `pagares.emitir`

Crea el pagaré desde un formato y lo envía a firmar: todos los firmantes reciben la invitación **a la vez** y firman en cualquier orden. El pagaré queda firmado cuando firma el último.

```json
{
  "formatoId": "0192f3a4-0000-7000-8000-0000000000aa",
  "referencia": "CRED-2026-00123",
  "nombre": "Pagaré crédito 00123",
  "enviarPorCorreo": true,
  "firmantes": [
    {
      "casilla": "deudor",
      "nombre": "Ana",
      "apellido": "Gómez",
      "correo": "ana@ejemplo.co",
      "documento": "1020304050",
      "celular": "3001234567"
    },
    { "casilla": "codeudor_1", "nombre": "Luis", "apellido": "Rojas", "correo": "luis@ejemplo.co" }
  ]
}
```

| Campo             | Obligatorio | Qué es                                                                                                                                                                                        |
| ----------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `formatoId`       | Sí          | El formato que se usa ([Formatos](https://firmas.kiai.co/#pagares-02-formatos))                                                                                                               |
| `referencia`      | Sí          | Cómo identifica su sistema este pagaré (por ejemplo, el número del crédito). Hasta 100 caracteres                                                                                             |
| `nombre`          | No          | Si no viene, el del formato                                                                                                                                                                   |
| `enviarPorCorreo` | No          | Por defecto `true`: Kiai le envía a cada firmante su invitación por correo. Con `false` no se envía                                                                                           |
| `firmantes`       | Sí          | Una persona por casilla del formato, con `casilla`, `nombre` y `correo`. Si el formato no tiene casillas, va solo el deudor con `casilla: "deudor"` y su firma queda en la hoja de evidencias |

Responde **201** con el pagaré y el encabezado `Location` con su URL.

## Idempotencia: reintentar es seguro

La `referencia` hace la emisión idempotente. Si su sistema reintenta (por un _timeout_, por ejemplo):

| Situación                                                                       | Respuesta                                                                   |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Primera vez con esa referencia                                                  | **201** y el pagaré nuevo                                                   |
| Ya existe un pagaré con esa referencia, el mismo formato y los mismos firmantes | **200** con **ese** pagaré: no se emite otro ni se repiten las invitaciones |
| La misma referencia con otro formato u otros firmantes                          | **409**: no es un reintento, es otro pagaré con una referencia repetida     |
| Otra petición con la misma referencia está emitiendo en este momento            | **409**: reintente en unos segundos                                         |

Ante un error de red, **reintente con la misma referencia**: nunca duplica el título.

## Otros errores

| Código | Por qué                                                                                         |
| ------ | ----------------------------------------------------------------------------------------------- |
| `400`  | Falta un campo, un correo no es válido, o los firmantes no cuadran con las casillas del formato |
| `402`  | El plan no tiene documentos disponibles (`code: PLAN_SIN_SALDO`)                                |
| `404`  | El formato no existe o es de otra empresa                                                       |

# 04 · Consulta y PDF

Todo requiere `pagares.consultar`.

## Listar

`GET /api/v1/pagares?$top=20&$skip=0&estado=FIRMADO_EN_BLANCO&buscar=00123`

| Parámetro | Qué hace                                                                          |
| --------- | --------------------------------------------------------------------------------- |
| `$top`    | Cuántos traer: de 1 a 100. Por defecto 20                                         |
| `$skip`   | Cuántos saltar, para paginar                                                      |
| `estado`  | `EN_FIRMA`, `FIRMADO_EN_BLANCO`, `LLENADO`, `ANULADO`, `PAGADO` o `CANCELADO`     |
| `buscar`  | Texto en el nombre, el formato, la referencia o el correo o nombre de un firmante |

Del más reciente al más antiguo:

```json
{
  "value": [
    {
      "id": "0192f3a4-0000-7000-8000-000000000001",
      "numero": 42,
      "referencia": "CRED-2026-00123",
      "nombre": "Pagaré crédito 00123",
      "formatoId": "0192f3a4-0000-7000-8000-0000000000aa",
      "formatoNombre": "Pagaré de libranza",
      "estado": "FIRMADO_EN_BLANCO",
      "creadoEn": "2026-10-27T15:00:00Z",
      "firmadoEn": "2026-10-27T15:04:01Z",
      "llenadoEn": null,
      "firmantes": [
        {
          "nombre": "Ana Gómez",
          "correo": "ana@ejemplo.co",
          "rol": "DEUDOR",
          "firmo": true,
          "firmadoEn": "2026-10-27T15:02:10Z"
        }
      ]
    }
  ],
  "count": 1
}
```

`count` es el total con los filtros aplicados. `numero` es el consecutivo del pagaré en su empresa.

## Por referencia

`GET /api/v1/pagares/por-referencia/{referencia}`: el pagaré que su sistema emitió con esa referencia, o **404**.

## Detalle

`GET /api/v1/pagares/{id}`: lo mismo del listado, y además el método de firma, la **huella** (SHA-256) del PDF vigente, lo llenado y el cierre:

```json
{
  "id": "0192f3a4-0000-7000-8000-000000000001",
  "estado": "LLENADO",
  "metodoFirma": "ADVANCED",
  "huellaVigente": "9f2c…",
  "llenado": {
    "en": "2026-11-02T10:00:00Z",
    "huellaEnBlanco": "4a7b…",
    "campos": { "valor_total": "1.500.000", "vencimiento": "2027-03-31" }
  },
  "cierre": null
}
```

`huellaEnBlanco` es la huella del documento firmado **antes** de llenarlo: con ella se prueba qué firmaron los firmantes.

## PDF

`GET /api/v1/pagares/{id}/pdf`: el PDF vigente (`application/pdf`). Es el firmado y, si ya se llenó, con los valores. Mientras no firmen todos no hay PDF y responde **404**.

# 05 · Llenado y cierre

Las dos requieren `pagares.llenar` y solo aplican a un pagaré **firmado por todos**.

## Llenar los espacios en blanco

`POST /api/v1/pagares/{id}/llenado`

```json
{
  "campos": { "valor_total": "1.500.000", "vencimiento": "2027-03-31" },
  "tablas": [{ "clave": "cuotas", "filas": [{ "numero": "1", "valor": "125.000" }] }]
}
```

- Las claves son las del formato ([Formatos](https://firmas.kiai.co/#pagares-02-formatos)).
- Moneda como `1.500.000` o `1500000`. Fechas como `yyyy-MM-dd`.
- Los valores se validan contra el formato **antes** de tocar el PDF: tipos, obligatorios, largo y número de filas.
- Se escribe **sin invalidar las firmas**, y queda registrada la huella del documento en blanco.
- Un pagaré se llena **una sola vez**.

Responde **200** con el detalle del pagaré, ya `LLENADO`.

| Código | Por qué                                                            |
| ------ | ------------------------------------------------------------------ |
| `400`  | Un valor no cumple el formato; `errors.campos` dice cuál y por qué |
| `404`  | No existe o es de otra empresa                                     |
| `409`  | Aún no lo firmaron todos, ya se llenó o está cerrado               |

## Cerrar

`POST /api/v1/pagares/{id}/cierre`

```json
{ "motivo": "CANCELADO", "observacion": "El crédito no se desembolsó." }
```

| `motivo`    | Cuándo                                                                        |
| ----------- | ----------------------------------------------------------------------------- |
| `PAGADO`    | El deudor pagó la obligación                                                  |
| `CANCELADO` | Se deja sin efecto sin que se pagara. **La** `observacion` **es obligatoria** |

El cierre **no se deshace** y un pagaré cerrado ya no se llena. Responde **200** con el detalle, ya `PAGADO` o `CANCELADO`.

| Código | Por qué                                            |
| ------ | -------------------------------------------------- |
| `400`  | Motivo inexistente, o se cancela sin decir por qué |
| `404`  | No existe o es de otra empresa                     |
| `409`  | Aún no lo firmaron todos, o ya está cerrado        |

# 06 · Avisos a su sistema

Kiai le avisa a su sistema cuando un pagaré cambia, para que no tenga que consultar a cada rato.

## Configuración

Se configura en el portal, en **Mi perfil → Ir a Integración**: la URL de su sistema (https), el secreto de firma y los eventos que quiere recibir. Es la **misma** integración que usan los Sobres: una sola URL y un solo secreto para los dos.

| Evento           | Cuándo                                                                 |
| ---------------- | ---------------------------------------------------------------------- |
| `pagare.firmado` | Firmaron todos: el pagaré quedó firmado en blanco y ya se puede llenar |
| `pagare.llenado` | Se llenaron los espacios en blanco                                     |
| `pagare.cerrado` | Se cerró como pagado o cancelado                                       |
| `pagare.anulado` | Se rechazó, venció o se canceló antes de que firmaran todos            |

Llegan los eventos que estén marcados. Si su integración se configuró antes de que existieran los avisos de pagarés, marque los de pagarés: no llegan solos.

## Qué llega

Un `POST` a su URL con este cuerpo:

```json
{
  "id": "0192f3a4-5b6c-7d8e-9f00-112233445566",
  "evento": "pagare.firmado",
  "fecha": "2026-10-27T15:04:05Z",
  "pagareId": "0192f3a4-0000-7000-8000-000000000001",
  "numero": 42,
  "referencia": "CRED-2026-00123",
  "formatoId": "0192f3a4-0000-7000-8000-0000000000aa",
  "firmadoEn": "2026-10-27T15:04:01Z",
  "pdf": "https://firmas.kiai.co/api/v1/pagares/0192f3a4-0000-7000-8000-000000000001/pdf"
}
```

Según el evento vienen además: `firmadoEn` y `pdf` (firmado), `llenadoEn` y `pdf` (llenado), `cerradoEn`, `motivo` y `observacion` (cerrado), `anuladoEn` y `motivo` (anulado: `RECHAZADO`, `VENCIDO` o `CANCELADO`). El `pdf` se descarga con su token, como cualquier otra llamada.

## Verificar que viene de Kiai

| Encabezado         | Valor                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------- |
| `X-Kiai-Event`     | El evento                                                                              |
| `X-Kiai-Event-Id`  | El `id` del aviso: el mismo en cada reintento                                          |
| `X-Kiai-Timestamp` | Segundos Unix del envío                                                                |
| `X-Kiai-Signature` | `sha256=` + HMAC-SHA256 en hexadecimal de `{X-Kiai-Timestamp}.{cuerpo}` con su secreto |

Calcule la firma sobre el cuerpo **tal como llega**, sin volver a serializarlo, y rechace avisos con más de unos minutos.

## Responder y reintentos

Responda **2xx** para darlo por recibido. Cualquier otra respuesta, o un error de red, se reintenta a los 1, 5 y 30 minutos y a las 2 y 6 horas. Agotados los intentos, el aviso queda en el **historial** del portal para reenviarlo a mano.

Un aviso puede llegar más de una vez: descarte los repetidos por `id`. Cada evento ocurre a lo sumo una vez por pagaré, así que `pagareId` + `evento` también sirve para descartar duplicados.

# 07 · Errores

Todo error responde `application/problem+json` (_Problem Details_, RFC 9457):

```json
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.10",
  "title": "No se puede en el estado actual",
  "status": 409,
  "detail": "El pagaré ya se llenó: se llena una sola vez.",
  "traceId": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-00"
}
```

Si escribe a soporte, incluya el `traceId`: es lo que permite encontrar la petición.

## Validación

Un `400` por datos inválidos trae `errors`, con el campo (en `camelCase`) y por qué:

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "referencia": ["Indique la referencia del pagaré en su sistema."],
    "firmantes[0].correo": ["El correo del firmante no es válido."]
  },
  "traceId": "00-…"
}
```

## Códigos

| Código | Significa                                                                                 | Qué hacer                                                                                     |
| ------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `400`  | La petición no es válida                                                                  | Corrija lo que dice `errors` o `detail`                                                       |
| `401`  | Falta el token o venció                                                                   | Pida uno nuevo ([Autenticación](https://firmas.kiai.co/#pagares-01-autenticacion-y-permisos)) |
| `402`  | El plan no tiene saldo (`code: PLAN_SIN_SALDO`)                                           | Recargue o renueve el plan                                                                    |
| `403`  | El token no tiene el permiso de esa operación                                             | Use una credencial con el scope que pide                                                      |
| `404`  | No existe o es de otra empresa                                                            | Revise el id o la credencial                                                                  |
| `409`  | La operación no aplica en el estado del pagaré, o la referencia ya se usó con otros datos | Consulte el pagaré y decida                                                                   |
| `500`  | Error inesperado                                                                          | Reintente; si se repite, escriba a soporte con el `traceId`                                   |
