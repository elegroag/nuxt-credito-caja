/**
 * PLANTILLA del seed del catálogo de APIs/servicios externos
 * (`api_proveedor` + `api_endpoint`).
 *
 * Este archivo SÍ se versiona y NO contiene credenciales: todos los secretos se
 * leen en tiempo de ejecución desde variables de entorno. El archivo real
 * `api-proveedores.seed.ts` está en .gitignore.
 *
 * Uso tras clonar el repositorio:
 *   cp prisma/seeders/api-proveedores.seed.example.ts prisma/seeders/api-proveedores.seed.ts
 *
 * Variables requeridas (se aceptan los nombres planos y los `NUXT_*` de Nitro):
 *   SISU      API_SISU_ENV, API_SISU_URL_{PRO,DEV}, API_SISU_TYPE_AUTH,
 *             API_SISU_BASIC_USER, API_SISU_BASIC_PASSWORD, API_SISU_CLIENT_ID
 *   KIAI      KIAI_ENV, KIAI_API_URL_{PRO,DEV}, KIAI_CLIENT_ID_{PRO,DEV},
 *             KIAI_SECRET_KEY_{PRO,DEV}
 *   FIRMAPLUS API_FIRMA_ENV, API_FIRMA_URL_{PRO,DEV}, API_FIRMA_TYPE_AUTH,
 *             API_FIRMA_BASIC_USER, API_FIRMA_BASIC_PASSWORD, API_FIRMA_CLIENT_ID
 *   FLASKPDF  API_FLASKPDF_ENV, API_FLASKPDF_URL_{PRO,DEV},
 *             API_FLASKPDF_USER, API_FLASKPDF_PASSWORD
 *   SMTP      MAIL_ENV, MAIL_HOST, MAIL_PORT, MAIL_USER, MAIL_PASSWORD
 *   SFTP      SFTP_ENV, SFTP_HOST, SFTP_PORT, SFTP_USER, SFTP_PASSWORD,
 *             SFTP_PRIVATE_KEY_BASE64, SFTP_PASSPHRASE
 *
 * Un proveedor sin `host` configurado se omite con advertencia.
 */
import type { PrismaClient } from "../generated/prisma/client";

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

export type ApiProveedorSeed = {
  codigo: string
  nombre: string
  host: string
  tipo_auth: TipoAuth
  usuario?: string
  password?: string
  endpoint_token?: string
  ambiente: Ambiente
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
  env?.toLowerCase() === "pro" || env?.toLowerCase() === "production" ? "production" : "development";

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

// Espejo de KIAI_AUTH_URL en server/services/api-kiai.ts
const KIAI_AUTH_HOST: Record<Ambiente, string> = {
  production: "https://usuarios.kiai.co",
  development: "https://usuarios-demo.kiai.co"
};

function buildSisu(): ApiProveedorSeed | null {
  const env = pick("API_SISU_ENV", "NUXT_API_SISU_ENV");
  const host = ambiente(env) === "production"
    ? pick("API_SISU_URL_PRO", "NUXT_API_SISU_URL_PRO")
    : pick("API_SISU_URL_DEV", "NUXT_API_SISU_URL_DEV");
  if (!host) return null;

  const clientId = pick("API_SISU_CLIENT_ID", "NUXT_API_SISU_CLIENT_ID");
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

  return {
    codigo: "SISU",
    nombre: "SISU Web (Comfaca)",
    host,
    tipo_auth: mapTipoAuth(pick("API_SISU_TYPE_AUTH", "NUXT_API_SISU_TYPE_AUTH"), "BASIC"),
    usuario: pick("API_SISU_BASIC_USER", "NUXT_API_SISU_BASIC_USER"),
    password: pick("API_SISU_BASIC_PASSWORD", "NUXT_API_SISU_BASIC_PASSWORD"),
    endpoint_token: `${host}/token`,
    ambiente: ambiente(env),
    endpoints: [
      {
        codigo: "token",
        nombre: "Obtener token",
        url: "token",
        metodo: "POST",
        body_estructura: { client_id: clientId ?? null, password: "<API_SISU_PASSWORD>" },
        client_id: clientId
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
  };
}

function buildKiai(): ApiProveedorSeed | null {
  const env = pick("KIAI_ENV", "NUXT_KIAI_ENV");
  const amb = ambiente(env);
  const host = amb === "production"
    ? pick("KIAI_API_URL_PRO", "NUXT_KIAI_API_URL_PRO")
    : pick("KIAI_API_URL_DEV", "NUXT_KIAI_API_URL_DEV");
  if (!host) return null;

  const clientId = amb === "production"
    ? pick("KIAI_CLIENT_ID_PRO", "NUXT_KIAI_CLIENT_ID_PRO")
    : pick("KIAI_CLIENT_ID_DEV", "NUXT_KIAI_CLIENT_ID_DEV");
  const secret = amb === "production"
    ? pick("KIAI_SECRET_KEY_PRO", "NUXT_KIAI_SECRET_KEY_PRO")
    : pick("KIAI_SECRET_KEY_DEV", "NUXT_KIAI_SECRET_KEY_DEV");

  return {
    codigo: "KIAI",
    nombre: "KIAI (firma digital)",
    host,
    tipo_auth: "BEARER_TOKEN",
    usuario: clientId,
    password: secret,
    endpoint_token: `${KIAI_AUTH_HOST[amb]}/api/oauth/token`,
    ambiente: amb,
    endpoints: [
      {
        codigo: "token",
        nombre: "OAuth client_credentials",
        url: "/api/oauth/token",
        metodo: "POST",
        body_estructura: { grant_type: "client_credentials", client_id: clientId ?? null, client_secret: "<secret>" },
        client_id: clientId
      },
      { codigo: "crear_proceso", nombre: "Crear proceso de firma", url: "/api/SignatureProcess/create", metodo: "POST" },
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
      }
    ]
  };
}

function buildFirmaPlus(): ApiProveedorSeed | null {
  const env = pick("API_FIRMA_ENV", "NUXT_API_FIRMA_ENV");
  const host = ambiente(env) === "production"
    ? pick("API_FIRMA_URL_PRO", "NUXT_API_FIRMA_URL_PRO")
    : pick("API_FIRMA_URL_DEV", "NUXT_API_FIRMA_URL_DEV");
  if (!host) return null;

  const clientId = pick("API_FIRMA_CLIENT_ID", "NUXT_API_FIRMA_CLIENT_ID");

  return {
    codigo: "FIRMAPLUS",
    nombre: "FirmaPlus (firma digital)",
    host,
    tipo_auth: mapTipoAuth(pick("API_FIRMA_TYPE_AUTH", "NUXT_API_FIRMA_TYPE_AUTH"), "BASIC"),
    usuario: pick("API_FIRMA_BASIC_USER", "NUXT_API_FIRMA_BASIC_USER"),
    password: pick("API_FIRMA_BASIC_PASSWORD", "NUXT_API_FIRMA_BASIC_PASSWORD"),
    endpoint_token: `${host}/token`,
    ambiente: ambiente(env),
    endpoints: [
      {
        codigo: "token",
        nombre: "Obtener token",
        url: "token",
        metodo: "POST",
        body_estructura: { client_id: clientId ?? null, password: "<API_FIRMA_PASSWORD>" },
        client_id: clientId
      },
      { codigo: "signer", nombre: "Enviar a firmar", url: "signer", metodo: "POST" },
      { codigo: "generar_solicitud", nombre: "Generar solicitud", url: "generarsolicitud", metodo: "POST" },
      { codigo: "certificar", nombre: "Certificar", url: "certificar", metodo: "POST" },
      {
        codigo: "consultar_solicitud",
        nombre: "Consultar solicitud",
        url: "consultarsolicitud/{id}",
        metodo: "GET",
        params: { id: "string" }
      },
      { codigo: "cancelar_solicitud", nombre: "Cancelar solicitud", url: "cancelarsolicitud", metodo: "PUT" }
    ]
  };
}

function buildFlaskPdf(): ApiProveedorSeed | null {
  const env = pick("API_FLASKPDF_ENV", "NUXT_API_FLASKPDF_ENV");
  const host = ambiente(env) === "production"
    ? pick("API_FLASKPDF_URL_PRO", "NUXT_API_FLASKPDF_URL_PRO")
    : pick("API_FLASKPDF_URL_DEV", "NUXT_API_FLASKPDF_URL_DEV");
  if (!host) return null;

  return {
    codigo: "FLASKPDF",
    nombre: "Flask PDF (generación de PDFs)",
    host,
    tipo_auth: "BASIC",
    usuario: pick("API_FLASKPDF_USER", "NUXT_API_FLASKPDF_BASIC_USER"),
    password: pick("API_FLASKPDF_PASSWORD", "NUXT_API_FLASKPDF_BASIC_PASSWORD"),
    ambiente: ambiente(env),
    endpoints: [
      { codigo: "generate_pdf", nombre: "Generar PDF de solicitud", url: "creditos/v2/generate-pdf", metodo: "POST" }
    ]
  };
}

function buildSmtp(): ApiProveedorSeed | null {
  const host = pick("MAIL_HOST", "NUXT_MAIL_HOST");
  if (!host) return null;

  const port = pick("MAIL_PORT", "NUXT_MAIL_PORT") ?? "465";

  return {
    codigo: "SMTP",
    nombre: "Correo saliente (SMTP)",
    host: `${host}:${port}`,
    tipo_auth: "BASIC",
    usuario: pick("MAIL_USER", "NUXT_MAIL_USER"),
    password: pick("MAIL_PASSWORD", "NUXT_MAIL_PASS"),
    ambiente: ambiente(pick("MAIL_ENV", "NUXT_MAIL_ENV")),
    endpoints: []
  };
}

function buildSftp(): ApiProveedorSeed | null {
  const host = pick("SFTP_HOST", "NUXT_SFTP_HOST");
  if (!host) return null;

  const port = pick("SFTP_PORT", "NUXT_SFTP_PORT") ?? "22";
  const privateKey = pick("SFTP_PRIVATE_KEY_BASE64", "NUXT_SFTP_PRIVATE_KEY_BASE64");

  return {
    codigo: "SFTP",
    nombre: "Transferencia de archivos (SFTP)",
    host: `${host}:${port}`,
    tipo_auth: privateKey ? "API_KEY" : "BASIC",
    usuario: pick("SFTP_USER", "NUXT_SFTP_USERNAME"),
    password: privateKey
      ? pick("SFTP_PASSPHRASE", "NUXT_SFTP_PASSPHRASE")
      : pick("SFTP_PASSWORD", "NUXT_SFTP_PASSWORD"),
    ambiente: ambiente(pick("SFTP_ENV", "NUXT_SFTP_ENV")),
    endpoints: []
  };
}

/** Catálogo construido desde las variables de entorno actuales. */
export function buildApiProveedores(): ApiProveedorSeed[] {
  const builders: Array<[string, () => ApiProveedorSeed | null]> = [
    ["SISU", buildSisu],
    ["KIAI", buildKiai],
    ["FIRMAPLUS", buildFirmaPlus],
    ["FLASKPDF", buildFlaskPdf],
    ["SMTP", buildSmtp],
    ["SFTP", buildSftp]
  ];

  const proveedores: ApiProveedorSeed[] = [];
  for (const [codigo, build] of builders) {
    const proveedor = build();
    if (proveedor) {
      proveedores.push(proveedor);
      continue;
    }
    console.warn(`⚠️  ${codigo}: sin host configurado en el entorno; no se siembra`);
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

  for (const proveedor of catalogo) {
    const { endpoints, ...datos } = proveedor;
    const created = await prisma.api_proveedor.upsert({
      where: { codigo: datos.codigo },
      create: {
        ...datos,
        usuario: datos.usuario ?? null,
        password: datos.password ?? null,
        endpoint_token: datos.endpoint_token ?? null,
        created_at: now,
        updated_at: now
      },
      update: {
        nombre: datos.nombre,
        host: datos.host,
        tipo_auth: datos.tipo_auth,
        ambiente: datos.ambiente,
        ...(datos.usuario ? { usuario: datos.usuario } : {}),
        ...(datos.password ? { password: datos.password } : {}),
        ...(datos.endpoint_token ? { endpoint_token: datos.endpoint_token } : {}),
        updated_at: now
      },
      select: { id: true }
    });

    for (const endpoint of endpoints) {
      await prisma.api_endpoint.upsert({
        where: {
          proveedor_id_codigo: { proveedor_id: created.id, codigo: endpoint.codigo }
        },
        create: {
          proveedor_id: created.id,
          codigo: endpoint.codigo,
          nombre: endpoint.nombre,
          url: endpoint.url,
          metodo: endpoint.metodo,
          params: endpoint.params ?? undefined,
          body_estructura: endpoint.body_estructura ?? undefined,
          client_id: endpoint.client_id ?? null,
          activo: true,
          created_at: now,
          updated_at: now
        },
        update: {
          nombre: endpoint.nombre,
          url: endpoint.url,
          metodo: endpoint.metodo,
          params: endpoint.params ?? undefined,
          body_estructura: endpoint.body_estructura ?? undefined,
          ...(endpoint.client_id ? { client_id: endpoint.client_id } : {}),
          updated_at: now
        }
      });
      totalEndpoints++;
    }
  }

  return { proveedores: catalogo.length, endpoints: totalEndpoints };
}
