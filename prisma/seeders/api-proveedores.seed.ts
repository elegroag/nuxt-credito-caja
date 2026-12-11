/**
 * Catálogo de APIs externas (`api_proveedor` + `api_endpoint`).
 *
 * Este archivo solo declara endpoints y metadatos públicos.
 * Host, auth y secretos se leen de `.env.proveedores` al hidratar.
 *
 * Uso: pnpm console proveedores:sync | pnpm db:seed:prod
 */
import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";
import type { Prisma, PrismaClient } from "../generated/prisma/client";

type TipoAuth = "BASIC" | "BEARER_TOKEN" | "OAUTH2_PASSWORD" | "API_KEY" | "NONE";
type Ambiente = "development" | "production";

export type ApiEndpointSeed = {
  codigo: string
  nombre: string
  url: string
  metodo: string
  params?: Record<string, string>
  body_estructura?: Record<string, unknown>
  client_id?: string
};

const toJsonInput = (
  value: Record<string, unknown> | undefined
): Prisma.InputJsonValue | undefined => {
  if (value === undefined) return undefined;
  return value as Prisma.InputJsonValue;
};

export type ApiProveedorSeed = {
  codigo: string
  nombre: string
  host: string
  tipo_auth: TipoAuth
  usuario?: string
  password?: string
  endpoint_token?: string
  ambiente: Ambiente
  /** Si true, este ambiente queda activo (máx. uno por codigo). */
  activo: boolean
  endpoints: ApiEndpointSeed[]
};

/** Definición versionable: sin secretos ni hosts de entorno. */
type ApiProveedorCatalog = {
  codigo: string
  nombre: string
  tipo_auth: TipoAuth
  endpoints: ApiEndpointSeed[]
};

const pick = (...names: string[]): string | undefined => {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return undefined;
};

const ambiente = (env?: string): Ambiente =>
  env?.toLowerCase() === "pro" || env?.toLowerCase() === "production"
    ? "production"
    : "development";

const mapTipoAuth = (raw: string | undefined, fallback: TipoAuth): TipoAuth => {
  const value = raw?.toLowerCase();
  if (!value) return fallback;
  if (value.includes("basic")) return "BASIC";
  if (value.includes("bearer")) return "BEARER_TOKEN";
  if (value.includes("oauth")) return "OAUTH2_PASSWORD";
  if (value.includes("key")) return "API_KEY";
  if (value === "none") return "NONE";
  return fallback;
};

let envLoaded = false;

/** Carga `.env` + override de `.env.proveedores` (idempotente). */
export function loadProveedoresEnv(): void {
  if (envLoaded) return;
  loadEnv();
  loadEnv({
    path: resolve(process.cwd(), ".env.proveedores"),
    override: true
  });
  envLoaded = true;
}

// Hosts públicos de auth KIAI (no son secretos; espejo de api-kiai.ts)
const KIAI_AUTH_HOST: Record<Ambiente, string> = {
  production: "https://usuarios.kiai.co",
  development: "https://usuarios-demo.kiai.co"
};

const post = (codigo: string, nombre: string, url: string): ApiEndpointSeed => ({
  codigo,
  nombre,
  url,
  metodo: "POST"
});

const get = (codigo: string, nombre: string, url: string): ApiEndpointSeed => ({
  codigo,
  nombre,
  url,
  metodo: "GET"
});

/** Catálogo estático: solo endpoints visibles. */
export const PROVEEDORES_CATALOG: ApiProveedorCatalog[] = [
  {
    codigo: "SISU",
    nombre: "SISU Web (Comfaca)",
    tipo_auth: "BASIC",
    endpoints: [
      {
        codigo: "token",
        nombre: "Obtener token",
        url: "token",
        metodo: "POST",
        body_estructura: {
          client_id: "<API_SISU_CLIENT_ID>",
          password: "<API_SISU_PASSWORD>"
        }
      },
      post("informacion_trabajador", "Información del trabajador", "company/informacion_trabajador"),
      get("trae_usuario", "Consultar usuario", "usuarios/trae_usuario/{username}"),
      get("puntos_asesor", "Puntos del asesor", "creditos/puntos-asesor/{username}"),
      post("datos_generales", "Datos generales de créditos", "creditos/datos-generales"),
      post("tipo_creditos", "Tipos de crédito", "creditos/tipo-creditos"),
      post("crear_solicitud", "Crear solicitud", "creditos/crear-solicitud"),
      post("listar_conyuges", "Listar cónyuges del trabajador", "affiliation/listar_conyuges_trabajador"),
      post("firma_digital_keys", "Llaves de firma digital", "mercurio/firma-digital-keys"),
      post("tiene_firma_digital", "Validar firma digital", "mercurio/tiene-firma-digital"),
      post("create_firma_digital_keys", "Crear llaves de firma digital", "mercurio/create-firma-digital-keys"),
      post("sender_email_contacts", "Enviar correo de contacto", "api/creditos/sender-email-contacts")
    ]
  },
  {
    codigo: "KIAI",
    nombre: "KIAI (firma digital)",
    tipo_auth: "BEARER_TOKEN",
    endpoints: [
      {
        codigo: "token",
        nombre: "OAuth client_credentials",
        url: "/api/oauth/token",
        metodo: "POST",
        body_estructura: {
          grant_type: "client_credentials",
          client_id: "<KIAI_CLIENT_ID>",
          client_secret: "<KIAI_SECRET_KEY>"
        }
      },
      post("crear_proceso", "Crear proceso de firma", "/api/SignatureProcess/create"),
      {
        codigo: "consultar_proceso",
        nombre: "Consultar proceso de firma",
        url: "/api/SignatureProcess/{id}",
        metodo: "GET",
        params: { id: "string" }
      },
      {
        codigo: "cancelar_proceso",
        nombre: "Cancelar proceso de firma",
        url: "/api/SignatureProcess/{id}/cancel",
        metodo: "POST",
        params: { id: "string" }
      },
      {
        codigo: "documento_firmado",
        nombre: "Descargar documento firmado",
        url: "/api/SignatureProcess/{id}/document/signed",
        metodo: "GET",
        params: { id: "string" }
      },
      {
        codigo: "auditoria",
        nombre: "Descargar certificado de auditoría",
        url: "/api/SignatureProcess/{id}/audit-trail-pdf",
        metodo: "GET",
        params: { id: "string" }
      },
      // API Pagarés v1 (/api/v1/pagares) — scopes pagares.consultar|emitir|llenar
      get("pagares_formatos", "Listar formatos de pagaré", "/api/v1/pagares/formatos"),
      {
        codigo: "pagares_formato",
        nombre: "Detalle de formato de pagaré",
        url: "/api/v1/pagares/formatos/{formatoId}",
        metodo: "GET",
        params: { formatoId: "string" }
      },
      {
        codigo: "pagares_emitir",
        nombre: "Emitir pagaré (enviar a firma)",
        url: "/api/v1/pagares",
        metodo: "POST",
        body_estructura: {
          formatoId: "string",
          referencia: "string",
          nombre: "string?",
          enviarPorCorreo: "boolean?",
          firmantes: [
            {
              casilla: "deudor|codeudor_*",
              nombre: "string",
              apellido: "string?",
              correo: "string",
              documento: "string?",
              celular: "string?"
            }
          ]
        }
      },
      {
        codigo: "pagares_listar",
        nombre: "Listar pagarés",
        url: "/api/v1/pagares",
        metodo: "GET",
        params: {
          $top: "number?",
          $skip: "number?",
          estado: "EN_FIRMA|FIRMADO_EN_BLANCO|LLENADO|ANULADO|PAGADO|CANCELADO?",
          buscar: "string?"
        }
      },
      {
        codigo: "pagares_por_referencia",
        nombre: "Consultar pagaré por referencia",
        url: "/api/v1/pagares/por-referencia/{referencia}",
        metodo: "GET",
        params: { referencia: "string" }
      },
      {
        codigo: "pagares_detalle",
        nombre: "Detalle de pagaré",
        url: "/api/v1/pagares/{id}",
        metodo: "GET",
        params: { id: "string" }
      },
      {
        codigo: "pagares_pdf",
        nombre: "Descargar PDF vigente del pagaré",
        url: "/api/v1/pagares/{id}/pdf",
        metodo: "GET",
        params: { id: "string" }
      },
      {
        codigo: "pagares_llenado",
        nombre: "Llenar espacios en blanco del pagaré",
        url: "/api/v1/pagares/{id}/llenado",
        metodo: "POST",
        params: { id: "string" },
        body_estructura: {
          campos: { "<clave>": "string" },
          tablas: [{ clave: "string", filas: [{ "<columna>": "string" }] }]
        }
      },
      {
        codigo: "pagares_cierre",
        nombre: "Cerrar pagaré (PAGADO o CANCELADO)",
        url: "/api/v1/pagares/{id}/cierre",
        metodo: "POST",
        params: { id: "string" },
        body_estructura: {
          motivo: "PAGADO|CANCELADO",
          observacion: "string?"
        }
      }
    ]
  },
  {
    codigo: "FIRMAPLUS",
    nombre: "FirmaPlus (firma digital)",
    tipo_auth: "BASIC",
    endpoints: [
      {
        codigo: "token",
        nombre: "Obtener token",
        url: "token",
        metodo: "POST",
        body_estructura: {
          client_id: "<API_FIRMA_CLIENT_ID>",
          password: "<API_FIRMA_PASSWORD>"
        }
      },
      post("signer", "Enviar a firmar", "signer"),
      post("generar_solicitud", "Generar solicitud", "generarsolicitud"),
      post("certificar", "Certificar", "certificar"),
      {
        codigo: "consultar_solicitud",
        nombre: "Consultar solicitud",
        url: "consultarsolicitud/{id}",
        metodo: "GET",
        params: { id: "string" }
      },
      {
        codigo: "cancelar_solicitud",
        nombre: "Cancelar solicitud",
        url: "cancelarsolicitud",
        metodo: "PUT"
      }
    ]
  },
  {
    codigo: "FLASKPDF",
    nombre: "Flask PDF (generación de PDFs)",
    tipo_auth: "BASIC",
    endpoints: [
      post("generate_pdf", "Generar PDF de solicitud", "creditos/v2/generate-pdf")
    ]
  },
  {
    codigo: "SMTP",
    nombre: "Correo saliente (SMTP)",
    tipo_auth: "BASIC",
    endpoints: []
  },
  {
    codigo: "SFTP",
    nombre: "Transferencia de archivos (SFTP)",
    tipo_auth: "BASIC",
    endpoints: []
  }
];

function catalogByCodigo(codigo: string): ApiProveedorCatalog | undefined {
  return PROVEEDORES_CATALOG.find(p => p.codigo === codigo);
}

function withTokenClientId(
  endpoints: ApiEndpointSeed[],
  clientId?: string
): ApiEndpointSeed[] {
  if (!clientId) return endpoints.map(e => ({ ...e }));
  return endpoints.map((endpoint) => {
    if (endpoint.codigo !== "token") return { ...endpoint };
    return { ...endpoint, client_id: clientId };
  });
}

const ALWAYS_INACTIVE = new Set(["FIRMAPLUS"]);

function preferredAmbiente(envKey: string, nuxtKey: string): Ambiente {
  return ambiente(pick(envKey, nuxtKey));
}

function hydrateSisu(): ApiProveedorSeed[] {
  const catalog = catalogByCodigo("SISU");
  if (!catalog) return [];

  const preferred = preferredAmbiente("API_SISU_ENV", "NUXT_API_SISU_ENV");
  const clientId = pick("API_SISU_CLIENT_ID", "NUXT_API_SISU_CLIENT_ID");
  const tipoAuth = mapTipoAuth(
    pick("API_SISU_TYPE_AUTH", "NUXT_API_SISU_TYPE_AUTH"),
    catalog.tipo_auth
  );
  const usuario = pick("API_SISU_BASIC_USER", "NUXT_API_SISU_BASIC_USER");
  const password = pick("API_SISU_BASIC_PASSWORD", "NUXT_API_SISU_BASIC_PASSWORD");

  const rows: ApiProveedorSeed[] = [];
  for (const amb of ["development", "production"] as Ambiente[]) {
    const host = amb === "production"
      ? pick("API_SISU_URL_PRO", "NUXT_API_SISU_URL_PRO")
      : pick("API_SISU_URL_DEV", "NUXT_API_SISU_URL_DEV");
    if (!host) continue;
    rows.push({
      codigo: catalog.codigo,
      nombre: catalog.nombre,
      host,
      tipo_auth: tipoAuth,
      usuario,
      password,
      endpoint_token: `${host}/token`,
      ambiente: amb,
      activo: !ALWAYS_INACTIVE.has(catalog.codigo) && amb === preferred,
      endpoints: withTokenClientId(catalog.endpoints, clientId)
    });
  }
  return rows;
}

/** Preferido: fila activa según NUXT_KIAI_ENV. Export para sync puntual. */
export function buildKiai(): ApiProveedorSeed | null {
  return hydrateKiai().find(p => p.activo) ?? hydrateKiai()[0] ?? null;
}

function hydrateKiai(): ApiProveedorSeed[] {
  loadProveedoresEnv();
  const catalog = catalogByCodigo("KIAI");
  if (!catalog) return [];

  const preferred = ambiente(pick("NUXT_KIAI_ENV"));
  const rows: ApiProveedorSeed[] = [];

  for (const amb of ["development", "production"] as Ambiente[]) {
    const host = amb === "production"
      ? pick("KIAI_API_URL_PRO", "NUXT_KIAI_API_URL_PRO")
      : pick("KIAI_API_URL_DEV", "NUXT_KIAI_API_URL_DEV");
    if (!host) continue;

    const clientId = amb === "production"
      ? pick("KIAI_CLIENT_ID_PRO", "NUXT_KIAI_CLIENT_ID_PRO")
      : pick("KIAI_CLIENT_ID_DEV", "NUXT_KIAI_CLIENT_ID_DEV");
    const secret = amb === "production"
      ? pick("KIAI_SECRET_KEY_PRO", "NUXT_KIAI_SECRET_KEY_PRO")
      : pick("KIAI_SECRET_KEY_DEV", "NUXT_KIAI_SECRET_KEY_DEV");

    rows.push({
      codigo: catalog.codigo,
      nombre: catalog.nombre,
      host,
      tipo_auth: catalog.tipo_auth,
      usuario: clientId,
      password: secret,
      endpoint_token: `${KIAI_AUTH_HOST[amb]}/api/oauth/token`,
      ambiente: amb,
      activo: amb === preferred,
      endpoints: withTokenClientId(catalog.endpoints, clientId)
    });
  }
  return rows;
}

function hydrateFirmaPlus(): ApiProveedorSeed[] {
  const catalog = catalogByCodigo("FIRMAPLUS");
  if (!catalog) return [];

  const preferred = preferredAmbiente("API_FIRMA_ENV", "NUXT_API_FIRMA_ENV");
  const clientId = pick("API_FIRMA_CLIENT_ID", "NUXT_API_FIRMA_CLIENT_ID");
  const tipoAuth = mapTipoAuth(
    pick("API_FIRMA_TYPE_AUTH", "NUXT_API_FIRMA_TYPE_AUTH"),
    catalog.tipo_auth
  );
  const usuario = pick("API_FIRMA_BASIC_USER", "NUXT_API_FIRMA_BASIC_USER");
  const password = pick("API_FIRMA_BASIC_PASSWORD", "NUXT_API_FIRMA_BASIC_PASSWORD");

  const rows: ApiProveedorSeed[] = [];
  for (const amb of ["development", "production"] as Ambiente[]) {
    const host = amb === "production"
      ? pick("API_FIRMA_URL_PRO", "NUXT_API_FIRMA_URL_PRO")
      : pick("API_FIRMA_URL_DEV", "NUXT_API_FIRMA_URL_DEV");
    if (!host) continue;
    rows.push({
      codigo: catalog.codigo,
      nombre: catalog.nombre,
      host,
      tipo_auth: tipoAuth,
      usuario,
      password,
      endpoint_token: `${host}/token`,
      ambiente: amb,
      activo: false, // legado: nunca activo
      endpoints: withTokenClientId(catalog.endpoints, clientId)
    });
  }
  // Preferido solo informativo; FIRMAPLUS siempre inactivo
  void preferred;
  return rows;
}

function hydrateFlaskPdf(): ApiProveedorSeed[] {
  const catalog = catalogByCodigo("FLASKPDF");
  if (!catalog) return [];

  const preferred = preferredAmbiente("API_FLASKPDF_ENV", "NUXT_API_FLASKPDF_ENV");
  const usuario = pick("API_FLASKPDF_USER", "NUXT_API_FLASKPDF_BASIC_USER");
  const password = pick("API_FLASKPDF_PASSWORD", "NUXT_API_FLASKPDF_BASIC_PASSWORD");

  const rows: ApiProveedorSeed[] = [];
  for (const amb of ["development", "production"] as Ambiente[]) {
    const host = amb === "production"
      ? pick("API_FLASKPDF_URL_PRO", "NUXT_API_FLASKPDF_URL_PRO")
      : pick("API_FLASKPDF_URL_DEV", "NUXT_API_FLASKPDF_URL_DEV");
    if (!host) continue;
    rows.push({
      codigo: catalog.codigo,
      nombre: catalog.nombre,
      host,
      tipo_auth: catalog.tipo_auth,
      usuario,
      password,
      ambiente: amb,
      activo: amb === preferred,
      endpoints: catalog.endpoints.map(e => ({ ...e }))
    });
  }
  return rows;
}

function hydrateSmtp(): ApiProveedorSeed[] {
  const catalog = catalogByCodigo("SMTP");
  if (!catalog) return [];

  const host = pick("MAIL_HOST", "NUXT_MAIL_HOST");
  if (!host) return [];

  const port = pick("MAIL_PORT", "NUXT_MAIL_PORT") ?? "465";
  const amb = preferredAmbiente("MAIL_ENV", "NUXT_MAIL_ENV");

  return [{
    codigo: catalog.codigo,
    nombre: catalog.nombre,
    host: `${host}:${port}`,
    tipo_auth: catalog.tipo_auth,
    usuario: pick("MAIL_USER", "NUXT_MAIL_USER"),
    password: pick("MAIL_PASSWORD", "NUXT_MAIL_PASS"),
    ambiente: amb,
    activo: true,
    endpoints: []
  }];
}

function hydrateSftp(): ApiProveedorSeed[] {
  const catalog = catalogByCodigo("SFTP");
  if (!catalog) return [];

  const host = pick("SFTP_HOST", "NUXT_SFTP_HOST");
  if (!host) return [];

  const port = pick("SFTP_PORT", "NUXT_SFTP_PORT") ?? "22";
  const privateKey = pick("SFTP_PRIVATE_KEY_BASE64", "NUXT_SFTP_PRIVATE_KEY_BASE64");
  const amb = preferredAmbiente("SFTP_ENV", "NUXT_SFTP_ENV");

  return [{
    codigo: catalog.codigo,
    nombre: catalog.nombre,
    host: `${host}:${port}`,
    tipo_auth: privateKey ? "API_KEY" : catalog.tipo_auth,
    usuario: pick("SFTP_USER", "NUXT_SFTP_USERNAME"),
    password: privateKey
      ? pick("SFTP_PASSPHRASE", "NUXT_SFTP_PASSPHRASE")
      : pick("SFTP_PASSWORD", "NUXT_SFTP_PASSWORD"),
    ambiente: amb,
    activo: true,
    endpoints: []
  }];
}

const HYDRATORS: Array<[string, () => ApiProveedorSeed[]]> = [
  ["SISU", hydrateSisu],
  ["KIAI", hydrateKiai],
  ["FIRMAPLUS", hydrateFirmaPlus],
  ["FLASKPDF", hydrateFlaskPdf],
  ["SMTP", hydrateSmtp],
  ["SFTP", hydrateSftp]
];

/** Catálogo hidratado desde `.env.proveedores` (una fila por codigo+ambiente). */
export function buildApiProveedores(): ApiProveedorSeed[] {
  loadProveedoresEnv();

  const proveedores: ApiProveedorSeed[] = [];
  for (const [codigo, hydrate] of HYDRATORS) {
    const rows = hydrate();
    if (rows.length === 0) {
      console.warn(`⚠️  ${codigo}: sin host configurado en .env.proveedores; no se siembra`);
      continue;
    }
    proveedores.push(...rows);
  }
  return proveedores;
}

/**
 * Sincroniza el catálogo. Los campos que el entorno no define se conservan
 * tal como están en la base de datos.
 */
export async function seedApiProveedores(prisma: PrismaClient): Promise<{
  proveedores: number
  endpoints: number
}> {
  const now = new Date();
  const catalogo = buildApiProveedores();
  let totalEndpoints = 0;

  const activosPorCodigo = new Map<string, bigint>();

  for (const proveedor of catalogo) {
    const { endpoints, activo, ...datos } = proveedor;
    const created = await prisma.api_proveedor.upsert({
      where: {
        codigo_ambiente: { codigo: datos.codigo, ambiente: datos.ambiente }
      },
      create: {
        ...datos,
        usuario: datos.usuario ?? null,
        password: datos.password ?? null,
        endpoint_token: datos.endpoint_token ?? null,
        activo,
        created_at: now,
        updated_at: now
      },
      update: {
        nombre: datos.nombre,
        host: datos.host,
        tipo_auth: datos.tipo_auth,
        activo,
        ...(datos.usuario ? { usuario: datos.usuario } : {}),
        ...(datos.password ? { password: datos.password } : {}),
        ...(datos.endpoint_token ? { endpoint_token: datos.endpoint_token } : {}),
        updated_at: now
      },
      select: { id: true, codigo: true, activo: true }
    });

    if (created.activo) {
      activosPorCodigo.set(created.codigo, created.id);
    }

    for (const endpoint of endpoints) {
      await prisma.api_endpoint.upsert({
        where: {
          proveedor_id_codigo: {
            proveedor_id: created.id,
            codigo: endpoint.codigo
          }
        },
        create: {
          proveedor_id: created.id,
          codigo: endpoint.codigo,
          nombre: endpoint.nombre,
          url: endpoint.url,
          metodo: endpoint.metodo,
          params: toJsonInput(endpoint.params),
          body_estructura: toJsonInput(endpoint.body_estructura),
          client_id: endpoint.client_id ?? null,
          activo: true,
          created_at: now,
          updated_at: now
        },
        update: {
          nombre: endpoint.nombre,
          url: endpoint.url,
          metodo: endpoint.metodo,
          params: toJsonInput(endpoint.params),
          body_estructura: toJsonInput(endpoint.body_estructura),
          ...(endpoint.client_id ? { client_id: endpoint.client_id } : {}),
          updated_at: now
        }
      });
      totalEndpoints++;
    }
  }

  // Garantiza un solo activo por codigo tras el sync
  for (const [codigo, keepId] of activosPorCodigo) {
    await prisma.api_proveedor.updateMany({
      where: { codigo, activo: true, NOT: { id: keepId } },
      data: { activo: false, updated_at: now }
    });
  }

  return { proveedores: catalogo.length, endpoints: totalEndpoints };
}
