# Informe de diagnóstico — Integración de Pagarés vía API KIAI

| Campo    | Valor                                                                                                                                                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fecha    | 2026-12-06                                                                                                                                                                                                                                 |
| Fuentes  | [`kiai-pagares.md`](./kiai-pagares.md) (API Pagarés v1), [`kiai.md`](./kiai.md) (Procesos de firma / Sobres), [`kiai-cambios-requeridos.md`](./kiai-cambios-requeridos.md), [`approval-signing-process.md`](./approval-signing-process.md) |
| Objetivo | Apoyar la decisión de cómo firmar y gestionar **pagarés** en Comfaca Crédito, según lo que permite la API de KIAI y lo que el sistema necesita hoy                                                                                         |
| Alcance  | Diagnóstico y recomendación operativa. **No implementa código.**                                                                                                                                                                           |

---

## 1. Resumen ejecutivo

KIAI ofrece **dos productos distintos** para firma digital:

| Producto                       | Rutas                       | Scopes                                                    | Qué firma                                                           |
| ------------------------------ | --------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------- |
| **Procesos de firma / Sobres** | API de procesos (`firma.*`) | `firma.enviar`, etc.                                      | Un PDF (o varios) que **tú subes** en base64                        |
| **Pagarés**                    | `/api/v1/pagares`           | `pagares.consultar` → `pagares.emitir` → `pagares.llenar` | Un título valor emitido desde un **formato** prearmado en el portal |

**Hallazgo central:** una credencial con `firma.enviar` **no** abre la API de pagarés. Subir un PDF de pagaré como anexo al proceso de firma **no** es el mecanismo previsto por KIAI para títulos valor (pagaré en blanco + carta de instrucciones + llenado posterior).

Hoy Comfaca:

1. Genera/guarda el PDF de la **solicitud**.
2. Carga **anexos** (pagaré, cartas, oficios) en `storage/anexos` vía `firmar_anexos`.
3. Inicia un **proceso de firma** KIAI con el documento de solicitud (`base64Document`).
4. El ítem **K-03** de `kiai-cambios-requeridos.md` aún propone incluir anexos en el mismo Sobre (`documents[]`).

Eso sirve para **cartas/oficios**, pero **no sustituye** el ciclo de vida legal del pagaré que KIAI modela en la API de Pagarés (`EN_FIRMA` → `FIRMADO_EN_BLANCO` → `LLENADO` → `PAGADO`/`CANCELADO`).

**Decisión a tomar:** separar el pagaré (API Pagarés) del resto de documentos (API de Sobres), o aceptar un modelo “todo en un Sobre” sabiendo que se pierde emisión, llenado, huella en blanco y cierre nativos del título.

---

## 2. Necesidad del sistema Comfaca

### 2.1 Qué debe lograr el negocio

| Necesidad                   | Descripción                                                                                                                                          |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formalizar crédito aprobado | Tras `APROBADA`, obtener firmas del titular (y codeudores si aplica)                                                                                 |
| Pagaré como título valor    | Emitir pagaré (típicamente en blanco con carta de instrucciones), obtener firmas y, cuando corresponda, **llenar** monto/plazos sin invalidar firmas |
| Evidencia                   | Conservar PDF firmado, huellas y auditoría                                                                                                           |
| Operación diaria            | Asesor inicia/cancela/reenvía desde `/admin/firmas` sin entrar al portal KIAI en lo posible                                                          |
| Trazabilidad                | Vincular el pagaré a `numero_solicitud` / radicado                                                                                                   |
| Otros documentos            | Solicitud PDF, cartas e instructivos también pueden requerir firma                                                                                   |

### 2.2 Qué hace el sistema hoy

```text
Trabajador radica → Asesor valida → APROBADA
       → Carga anexos (PDF pagaré/cartas) en BD local
       → Inicia proceso KIAI (Sobre) con PDF solicitud (+ anexos pendientes K-03)
       → Firmantes OTP/CLICK en KIAI
       → Worker sincroniza estado → FIRMADO
```

- **Anexos:** almacenamiento local (`firmar-anexos.service.ts`); no hay cliente HTTP hacia `/api/v1/pagares`.
- **Cliente KIAI actual:** `api-kiai.ts` orientado a **procesos de firma**, no a pagarés.
- **Seguimiento:** polling/worker; webhooks de pagarés aún no modelados.

---

## 3. Qué propone la API de Pagarés (herramientas disponibles)

Base: `https://firmas-demo.kiai.co` (pruebas) / `https://firmas.kiai.co` (producción). Prefijo: `/api/v1/pagares`. Auth: OAuth2 _client credentials_ (token ~60 min).

### 3.1 Capacidades por scope

| Scope               | Herramientas                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------- |
| `pagares.consultar` | Listar/ver formatos; listar/consultar pagarés; buscar por `referencia`; descargar PDF vigente |
| `pagares.emitir`    | Todo lo anterior + `POST /pagares` (emisión + envío a firma)                                  |
| `pagares.llenar`    | Todo lo anterior + llenar espacios + cerrar (`PAGADO` / `CANCELADO`)                          |

### 3.2 Endpoints relevantes

| Paso     | Método                                       | Uso en Comfaca                                                                |
| -------- | -------------------------------------------- | ----------------------------------------------------------------------------- |
| Formatos | `GET /formatos`, `GET /formatos/{id}`        | Elegir plantilla (casillas deudor/codeudor, espacios a llenar, `metodoFirma`) |
| Emisión  | `POST /pagares`                              | Crear pagaré + invitaciones; `referencia` = radicado/solicitud (idempotente)  |
| Consulta | `GET /pagares/{id}`, `/por-referencia/{ref}` | Estado, firmantes, huellas                                                    |
| PDF      | `GET /pagares/{id}/pdf`                      | Solo cuando ya firmaron todos                                                 |
| Llenado  | `POST /pagares/{id}/llenado`                 | Escribir monto/vencimiento/etc. **una vez**, sin invalidar firmas             |
| Cierre   | `POST /pagares/{id}/cierre`                  | `PAGADO` o `CANCELADO` (irreversible)                                         |
| Avisos   | Webhooks                                     | `pagare.firmado`, `pagare.llenado`, `pagare.cerrado`, `pagare.anulado` + HMAC |

### 3.3 Ciclo de vida nativo del pagaré

```text
[Formato en portal KIAI]
        │
        ▼
POST emitir ──────────────► EN_FIRMA
        │                     (todos firman en paralelo)
        │  pagare.firmado
        ▼
 FIRMADO_EN_BLANCO ───────► (PDF + huellaEnBlanco disponibles)
        │
        │  POST llenado
        ▼
     LLENADO
        │
        │  POST cierre
        ▼
  PAGADO / CANCELADO

(Si rechazan/vence/cancelan antes de completar firmas → ANULADO)
```

**Implicación:** el PDF del pagaré **no se “carga” desde Comfaca hacia `/pagares`**. Se **emite** desde un formato ya existente en KIAI. La carga de un PDF propio al Sobre es otro producto.

---

## 4. Brecha actual vs API recomendada

| Aspecto                 | Situación actual (Sobres + anexos locales) | API Pagarés                                     |
| ----------------------- | ------------------------------------------ | ----------------------------------------------- |
| Origen del documento    | PDF subido por el asesor                   | Formato predefinido en portal                   |
| Credenciales            | Scopes de firma                            | Scopes `pagares.*` (separados)                  |
| Orden de firma          | Secuencial configurable en Sobres          | Simultáneo (todos a la vez)                     |
| Estado post-firma       | `COMPLETED` del proceso                    | `FIRMADO_EN_BLANCO`                             |
| Llenar monto después    | No modelado                                | Endpoint dedicado + huella en blanco            |
| Cierre pagado/cancelado | No modelado                                | Endpoint de cierre                              |
| Idempotencia            | Depende de lógica propia                   | `referencia` nativa en emisión                  |
| Cobro del plan          | Por documento del proceso                  | 1 documento cuando firma el **último** firmante |

---

## 5. Flujo operativo **recomendado**

### 5.1 Modelo objetivo (híbrido)

Usar **cada API para lo que fue diseñada**:

| Documento                                                     | Canal KIAI                | Motivo                                             |
| ------------------------------------------------------------- | ------------------------- | -------------------------------------------------- |
| **Pagaré** (+ carta de instrucciones embebida en el formato)  | API **Pagarés**           | Emisión, firma en blanco, llenado, cierre, huellas |
| **Solicitud / oficios / cartas sueltas** que no son el título | API **Sobres / procesos** | PDF(s) generados o cargados por Comfaca            |

### 5.2 Flujo recomendado paso a paso

```text
1. Prerrequisitos (una vez / por línea de crédito)
   - Armar Formato(s) en portal KIAI (Pagarés → Formatos)
   - Credencial API con scopes pagares.consultar + pagares.emitir
     (+ pagares.llenar solo en el servicio que llene/cierre)
   - Configurar webhooks (misma integración que Sobres) con eventos pagare.*

2. En el crédito (por solicitud aprobada)
   a. Asesor aprueba solicitud (APROBADA)
   b. Sistema lista formatos (GET /formatos) y elige el formatoId
      (parametrizado por línea/convenio o selección en UI)
   c. Sistema emite pagaré (POST /pagares):
        - referencia = numero_solicitud (o CRED-{radicado})
        - firmantes mapeados a casillas (deudor, codeudor_*)
        - enviarPorCorreo = true
      → estado EN_FIRMA; reintentos con la misma referencia son seguros
   d. En paralelo o después: proceso de Sobre para PDF de solicitud
      y/o cartas que NO sean el pagaré (si aún deben firmarse)

3. Seguimiento
   - Preferir webhook pagare.firmado (verificar HMAC + deduplicar event id)
   - Complementar con GET por referencia si hace falta
   - Al FIRMADO_EN_BLANCO: descargar PDF, guardar huella, actualizar UI admin

4. Post-desembolso / formalización monetaria (si aplica al negocio)
   - POST /llenado con campos del formato (valor, vencimiento, cuotas…)
   - Más adelante POST /cierre { motivo: PAGADO | CANCELADO }

5. Anulación / reintento
   - Si ANULADO (rechazo/vencimiento): emitir de nuevo solo con
     NUEVA referencia o tras resolver conflicto 409
   - No “re-subir PDF” al endpoint de pagarés
```

### 5.3 Principios recomendados

1. **Separar credenciales / scopes:** emisión vs llenado (principio de menor privilegio de KIAI).
2. **`referencia` = clave de negocio estable** (radicado) para idempotencia y consulta.
3. **Webhooks primero**, polling como respaldo (misma filosofía que K-13 en procesos).
4. **No mezclar** el PDF del pagaré en `documents[]` del Sobre si el título debe vivir en API Pagarés.
5. **Parametrizar `formatoId`** (por línea de crédito / convenio), no hardcodear.
6. **Persistir en BD** `pagareId`, estado KIAI, huellas, rutas de PDF y eventos recibidos.
7. **UI admin:** emitir / consultar / descargar PDF / llenar / cerrar; dejar de tratar el pagaré solo como “anexo PDF subido”.

### 5.4 Alcances de implementación sugeridos (para decidir después)

| Alcance           | Incluye                                                      | No incluye                                               |
| ----------------- | ------------------------------------------------------------ | -------------------------------------------------------- |
| **Mínimo viable** | Cliente `pagares` + emitir + consultar + PDF + estado en UI  | Llenado/cierre automáticos (se hacen en portal o fase 2) |
| **Completo**      | Mínimo + webhooks + llenado + cierre + tabla de trazabilidad | Rediseñar todo el flujo de Sobres                        |

---

## 6. Flujos **no recomendados**

| #   | Práctica                                                                                                                   | Por qué no                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | Subir un PDF de pagaré como anexo y firmarlo solo con API de **Sobres**, esperando el mismo ciclo legal que un pagaré KIAI | No hay `FIRMADO_EN_BLANCO`, llenado con preservación de firmas, `huellaEnBlanco` ni cierre `PAGADO`/`CANCELADO` nativos |
| 2   | Reutilizar la credencial de `firma.enviar` para llamar `/api/v1/pagares`                                                   | KIAI lo documenta explícitamente: los scopes de pagarés son **propios**; responderá 403                                 |
| 3   | Intentar “cargar el PDF del pagaré” con `POST /pagares` como si fuera upload genérico                                      | La emisión exige `formatoId` + firmantes por casilla; el PDF lo materializa KIAI desde el formato                       |
| 4   | Incluir el pagaré en `documents[]` del mismo proceso **y** además emitirlo por API Pagarés                                 | Doble título / doble cobro / firmas inconsistentes / dos fuentes de verdad                                              |
| 5   | Emitir sin `referencia` de negocio o reutilizar la misma referencia con firmantes/formato distintos                        | Pierde idempotencia; el segundo intento da **409** y complica reintentos                                                |
| 6   | Dar `pagares.llenar` a todos los servicios o a operadores de solo consulta                                                 | Llenar escribe el monto de un título ya firmado; KIAI recomienda restringirlo al sistema que realmente lo hace          |
| 7   | Confiar solo en polling agresivo e ignorar webhooks de `pagare.*`                                                          | Más carga, más latencia y riesgo de desfase; los avisos ya comparten integración con Sobres                             |
| 8   | Tratar `ANULADO` como “cancelar y reenviar el mismo id”                                                                    | El pagaré anulado no se “reabre”; hay que emitir de nuevo con reglas claras de referencia                               |
| 9   | Llenar antes de que firmen todos / llenar dos veces / cerrar y luego llenar                                                | La API responde **409**; el llenado es único y solo post-firma completa                                                 |
| 10  | Usar anexos locales de pagaré como fuente de verdad después de emitir en KIAI                                              | El PDF vigente y las huellas viven en KIAI (`GET .../pdf`); el archivo local queda obsoleto                             |

---

## 7. Impacto en módulos actuales

| Componente                        | Impacto si se adopta API Pagarés                                                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `firmar_anexos` / `GestionAnexos` | Dejar de usarse para el **pagaré** (o limitar a oficios no-título). Evitar que el asesor “suba el pagaré PDF” como único camino               |
| `api-kiai.ts`                     | Mantener para Sobres; **nuevo** cliente/servicio para `/api/v1/pagares`                                                                       |
| `proceso-firmado-adm` / K-03      | Completar K-03 solo para documentos que sigan en Sobre; **excluir** pagaré del merge si se emite por API Pagarés                              |
| Worker / monitor firmas           | Extender o crear sincronización de estados `EN_FIRMA`… o consumir webhooks `pagare.*`                                                         |
| Manual admin (`/admin/ayuda`)     | Actualizar sección de firmas cuando se implemente                                                                                             |
| Credenciales / `api_proveedores`  | **Decisión A:** ampliar el catálogo del proveedor `KIAI` con endpoints `/api/v1/pagares/*` (misma credencial debe incluir scopes `pagares.*`) |

---

## 8. Matriz de decisión

| Criterio                                     | Solo Sobres (+ anexos PDF)    | Solo API Pagarés                  | **Híbrido (recomendado)** |
| -------------------------------------------- | ----------------------------- | --------------------------------- | ------------------------- |
| Alineación con doc. KIAI para títulos valor  | Baja                          | Alta                              | Alta                      |
| Llenado post-firma sin invalidar firmas      | No                            | Sí                                | Sí (pagaré)               |
| Firmar solicitud/cartas generadas en Comfaca | Sí                            | No (no es el caso de uso)         | Sí (Sobres)               |
| Esfuerzo de desarrollo                       | Bajo (cerrar K-03)            | Medio–alto                        | Medio–alto                |
| Riesgo legal/operativo del pagaré            | Alto si se espera título KIAI | Bajo si el formato está bien      | Bajo                      |
| Cambios de UX asesor                         | Menores                       | Altos (dejar de subir PDF pagaré) | Medios                    |
| Credenciales / scopes                        | Actuales                      | Nuevos `pagares.*`                | Ambos                     |

### Preguntas de negocio que desbloquean la implementación

1. ¿El pagaré debe ser **en blanco con carta de instrucciones** y llenarse después del desembolso/condiciones finales?
2. ¿Existen ya formatos en el portal KIAI de Comfaca, o hay que crearlos antes de integrar?
3. ¿Las cartas/oficios deben firmarse en el **mismo acto** que el pagaré, o pueden ir en un Sobre aparte?
4. ¿Quién llena el pagaré (sistema automático al desembolsar vs. acción manual del admin)?
5. ¿Ambiente demo ya tiene scopes `pagares.*` habilitados en la credencial actual?

---

## 9. Recomendación final

1. **Adoptar el flujo híbrido:** pagaré → API Pagarés; solicitud y anexos no-título → API Sobres.
2. **No avanzar K-03 metiendo el pagaré PDF en `documents[]`** como solución definitiva del título valor; eso perpetúa un modelo que la API de Pagarés considera obsoleto para este caso.
3. **Fase 1 (decisión técnica mínima):** credenciales `pagares.emitir`, emisión por solicitud aprobada, consulta/PDF, persistencia de `pagareId` + estado, UI admin de seguimiento.
4. **Fase 2:** webhooks `pagare.*`, llenado y cierre con scope `pagares.llenar` acotado.
5. **Mantener anexos locales** solo para documentos que no sean el pagaré emitido por KIAI.

### Qué queda explícitamente fuera de esta recomendación

- Reemplazar por completo la API de Sobres (sigue siendo necesaria para la solicitud y otros PDF).
- Emitir pagarés sin formatos creados en el portal.
- Implementar llenado automático sin definición clara de cuándo y con qué datos se completan los espacios.

---

## 10. Referencias rápidas

- Contrato OpenAPI Pagarés: https://firmas.kiai.co/assets/documentacion/pagares/openapi-v1.yaml
- Guía capturada en repo: [`docs/kiai-pagares.md`](./kiai-pagares.md)
- Procesos de firma actuales: [`docs/kiai.md`](./kiai.md), [`docs/kiai-cambios-requeridos.md`](./kiai-cambios-requeridos.md)
- Flujo admin de aprobación/firma: [`docs/approval-signing-process.md`](./approval-signing-process.md)

---

## 11. Catálogo de endpoints en proveedor `KIAI` (decisión A)

Se amplió el catálogo estático en `prisma/seeders/api-proveedores.seed.ts` (y el `.example`) con estos códigos bajo el proveedor existente `KIAI`:

| Código                   | Método | Path                                          |
| ------------------------ | ------ | --------------------------------------------- |
| `pagares_formatos`       | GET    | `/api/v1/pagares/formatos`                    |
| `pagares_formato`        | GET    | `/api/v1/pagares/formatos/{formatoId}`        |
| `pagares_emitir`         | POST   | `/api/v1/pagares`                             |
| `pagares_listar`         | GET    | `/api/v1/pagares`                             |
| `pagares_por_referencia` | GET    | `/api/v1/pagares/por-referencia/{referencia}` |
| `pagares_detalle`        | GET    | `/api/v1/pagares/{id}`                        |
| `pagares_pdf`            | GET    | `/api/v1/pagares/{id}/pdf`                    |
| `pagares_llenado`        | POST   | `/api/v1/pagares/{id}/llenado`                |
| `pagares_cierre`         | POST   | `/api/v1/pagares/{id}/cierre`                 |

Para persistirlos en BD: sync de proveedores (`pnpm console proveedores:sync` o el seed de producción que invoque `seedApiProveedores`). El cliente HTTP de pagarés aún no está implementado; cuando exista deberá resolver rutas con `endpointByCodigo` + `joinProveedorUrl`.

**Prerrequisito operativo:** la credencial OAuth del proveedor `KIAI` debe incluir scopes `pagares.consultar` / `pagares.emitir` (y `pagares.llenar` solo si se usará llenado/cierre).

---

## 12. Próximo paso sugerido (fuera de este informe)

Con este diagnóstico, el equipo puede elegir:

- **A)** Implementar cliente + emisión + consulta (MVP pagaré).
- **B)** MVP + webhooks + llenado/cierre (ciclo completo).
- **C)** Solo ajustar documentación/UX interna y crear formatos en portal, sin código aún.

La elección debe responder las preguntas de la sección 8 antes de abrir desarrollo.
