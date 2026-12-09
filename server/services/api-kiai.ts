import { randomUUID } from "node:crypto";
import { loggerService } from "~~/server/utils/logger.service";
import { resolveProveedorActivo } from "~~/server/services/proveedores/resolve-proveedor.service";

const Log = loggerService();

export interface KiaiRuntimeConfig {
  kiai: {
    env: string
    simulation?: boolean
    grant_type: string
    api_url_pro: string
    api_url_dev: string
    client_id_pro: string
    client_id_dev: string
    secret_key_pro: string
    secret_key_dev: string
  }
}

export type KiaiProcessStatus
  = | "DRAFT"
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";

export interface KiaiSigner {
  firstName: string
  lastName: string
  email: string
  phoneIndicative?: string
  phoneNumber?: string
  identificationTypeCode?: string
  identificationNumber?: string
  signingOrder: number
}

export interface KiaiCreateProcessRequest {
  processName: string
  processDescription?: string
  signatureMethod: "CLICK" | "ADVANCED" | "HANDWRITTEN"
  authenticationMethodCode?: "OTP_EMAIL" | "OTP_SMS" | "OTP_WHATSAPP"
  isSequential?: boolean
  deadlineDays?: number
  isSendByEmail?: boolean
  messageEmail?: string
  externalReference?: string
  base64Document: string
  documentFileName?: string
  signers: KiaiSigner[]
  reminderEnabled?: boolean
  reminderIntervalDays?: number
}

export interface KiaiProcess {
  id: string
  processName: string
  status: KiaiProcessStatus
  expiresAt?: string | null
  createdAt?: string
  signersCount?: number
}

export interface KiaiProcessSigner {
  id: string
  firstName: string
  lastName: string
  email: string
  status: string
  signingOrder: number
  signedAt?: string | null
  declinedAt?: string | null
  declineReason?: string | null
}

export interface KiaiProcessDetail extends KiaiProcess {
  completedAt?: string | null
  signers: KiaiProcessSigner[]
}

export interface KiaiMessageResponse {
  message: string
}

export interface KiaiDocumentResponse {
  fileName?: string
  base64String: string
  mimeType?: string
}

interface KiaiTokenResponse {
  access_token?: string
  expires_in?: number
}

interface KiaiFetchError {
  status?: number
  statusCode?: number
  response?: { status?: number }
  data?: { message?: string, error?: string, error_description?: string }
  message?: string
}

// Servicio de autenticación (GU), distinto del de firmas. La URL de producción no está confirmada por KIAI.
export const KIAI_AUTH_URL = {
  pro: "https://usuarios.kiai.co",
  dev: "https://usuarios-demo.kiai.co"
} as const;

// La vigencia del token no está confirmada por KIAI (15 min o 1 h); sin expires_in se asume la menor.
const DEFAULT_TOKEN_TTL_S = 15 * 60;
const TOKEN_MARGIN_MS = 60 * 1000;

const tokenCache = new Map<string, { token: string, expiresAt: number }>();

// fetch nativo: el worker de server/nohup corre con tsx fuera de Nitro y ofetch no es dependencia directa
const httpJson = async <T>(
  url: string,
  init: { method: string, headers?: Record<string, string>, body?: object }
): Promise<T> => {
  const response = await fetch(url, {
    method: init.method,
    headers: {
      "Accept": "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers
    },
    body: init.body ? JSON.stringify(init.body) : undefined
  });

  const text = await response.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = { message: text.slice(0, 500) };
  }

  if (!response.ok) {
    throw Object.assign(new Error(`HTTP ${response.status} ${response.statusText}`), {
      status: response.status,
      data
    });
  }
  return data as T;
};

const errorStatus = (e: unknown): number => {
  const err = e as KiaiFetchError;
  return Number(err?.status || err?.statusCode || err?.response?.status || 0);
};

const toKiaiError = (e: unknown, operacion: string): Error => {
  const err = e as KiaiFetchError;
  const status = errorStatus(e);
  const detalle = err?.data?.message || err?.data?.error_description || err?.data?.error || err?.message || "Error desconocido";
  const error = new Error(`KIAI ${operacion}: ${detalle}`) as Error & { statusCode?: number };
  error.statusCode = status || 502;
  return error;
};

const mockProcess = (status: KiaiProcessStatus, id: string, body?: KiaiCreateProcessRequest): KiaiProcessDetail => {
  const now = new Date();
  const expires = new Date(now.getTime() + (body?.deadlineDays ?? 7) * 86400000);
  return {
    id,
    processName: body?.processName || "Proceso simulado",
    status,
    expiresAt: expires.toISOString(),
    createdAt: now.toISOString(),
    completedAt: null,
    signersCount: body?.signers.length ?? 0,
    signers: (body?.signers ?? []).map((s) => ({
      id: randomUUID(),
      firstName: s.firstName,
      lastName: s.lastName,
      email: s.email,
      status: "PENDING",
      signingOrder: s.signingOrder
    }))
  };
};

type KiaiResolvedCtx = {
  simulation: boolean
  envLabel: string
  tokenUrl: string
  apiUrl: string
  clientId: string
  clientSecret: string
  grantType: string
  cacheKey: string
};

const kiaiAuthHostFromAmbiente = (amb: string) =>
  amb === "production" ? KIAI_AUTH_URL.pro : KIAI_AUTH_URL.dev;

const apiKiai = (config?: KiaiRuntimeConfig | null, opts?: { accessToken?: string }) => {
  const resolveCtx = async (): Promise<KiaiResolvedCtx> => {
    if (config?.kiai) {
      const kiai = config.kiai;
      const isPro = kiai.env === "pro";
      const authUrl = isPro ? KIAI_AUTH_URL.pro : KIAI_AUTH_URL.dev;
      const apiUrl = isPro ? kiai.api_url_pro : kiai.api_url_dev;
      const clientId = isPro ? kiai.client_id_pro : kiai.client_id_dev;
      const clientSecret = isPro ? kiai.secret_key_pro : kiai.secret_key_dev;
      return {
        simulation: kiai.simulation ?? kiai.env === "dev",
        envLabel: kiai.env,
        tokenUrl: `${authUrl}/api/oauth/token`,
        apiUrl,
        clientId,
        clientSecret,
        grantType: kiai.grant_type || "client_credentials",
        cacheKey: `${authUrl}|${clientId}`
      };
    }

    // Credenciales: api_proveedor. Modo simulación: solo flag KIAI_SIMULATION del .env.
    const simulation = process.env.KIAI_SIMULATION === "true";
    const p = await resolveProveedorActivo("KIAI");
    const tokenUrl = p.endpoint_token
      || `${kiaiAuthHostFromAmbiente(p.ambiente)}/api/oauth/token`;
    const clientId = p.usuario || "";
    const clientSecret = p.password || "";

    if (!simulation) {
      if (!clientId || !clientSecret) {
        throw new Error(
          `KIAI: faltan usuario/password (client_id/secret) en api_proveedor activo (${p.ambiente})`
        );
      }
      if (!p.host) {
        throw new Error(`KIAI: falta host en api_proveedor activo (${p.ambiente})`);
      }
    }

    return {
      simulation,
      envLabel: String(p.ambiente),
      tokenUrl,
      apiUrl: p.host || "",
      clientId,
      clientSecret,
      grantType: "client_credentials",
      cacheKey: `${tokenUrl}|${clientId || "simulation"}`
    };
  };

  const seedAccessToken = async () => {
    if (!opts?.accessToken) return;
    const ctx = await resolveCtx();
    if (!tokenCache.has(ctx.cacheKey)) {
      tokenCache.set(ctx.cacheKey, {
        token: opts.accessToken,
        expiresAt: Date.now() + DEFAULT_TOKEN_TTL_S * 1000
      });
    }
  };

  const getToken = async (force = false): Promise<string> => {
    await seedAccessToken();
    const ctx = await resolveCtx();
    if (ctx.simulation) return "MOCK-TOKEN";

    const cached = tokenCache.get(ctx.cacheKey);
    if (!force && cached && cached.expiresAt - TOKEN_MARGIN_MS > Date.now()) {
      return cached.token;
    }

    if (ctx.grantType !== "client_credentials") {
      throw new Error(`KIAI: grant_type "${ctx.grantType}" no soportado; use client_credentials`);
    }
    if (!ctx.clientId || !ctx.clientSecret) {
      throw new Error(`KIAI: faltan credenciales en api_proveedor (${ctx.envLabel})`);
    }

    try {
      const data = await httpJson<KiaiTokenResponse>(ctx.tokenUrl, {
        method: "POST",
        body: {
          grant_type: "client_credentials",
          client_id: ctx.clientId,
          client_secret: ctx.clientSecret
        }
      });

      if (!data?.access_token) {
        throw new Error("respuesta sin access_token");
      }

      const ttl = Number(data.expires_in) > 0 ? Number(data.expires_in) : DEFAULT_TOKEN_TTL_S;
      tokenCache.set(ctx.cacheKey, { token: data.access_token, expiresAt: Date.now() + ttl * 1000 });
      return data.access_token;
    } catch (e: unknown) {
      tokenCache.delete(ctx.cacheKey);
      throw toKiaiError(e, "token");
    }
  };

  const request = async <T>(
    method: "GET" | "POST" | "PUT",
    path: string,
    operacion: string,
    body?: object
  ): Promise<T> => {
    const ctx = await resolveCtx();
    if (!ctx.apiUrl) {
      throw new Error(`KIAI: falta host activo en api_proveedor (${ctx.envLabel})`);
    }

    const send = async (token: string) =>
      httpJson<T>(`${ctx.apiUrl.replace(/\/$/, "")}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body
      });

    try {
      return await send(await getToken());
    } catch (e: unknown) {
      if (errorStatus(e) === 401) {
        try {
          return await send(await getToken(true));
        } catch (retryError: unknown) {
          throw toKiaiError(retryError, operacion);
        }
      }
      throw toKiaiError(e, operacion);
    }
  };

  const crearProceso = async (body: KiaiCreateProcessRequest): Promise<KiaiProcess> => {
    const ctx = await resolveCtx();
    if (ctx.simulation) {
      const proceso = mockProcess(body.isSendByEmail ? "IN_PROGRESS" : "DRAFT", `MOCK-${randomUUID()}`, body);
      Log.info("KIAI MOCK: crear proceso", {
        id: proceso.id,
        externalReference: body.externalReference,
        signers: body.signers.map(s => ({ email: s.email, signingOrder: s.signingOrder }))
      });
      return proceso;
    }
    return request<KiaiProcess>("POST", "/api/SignatureProcess/create", "crear proceso", body);
  };

  const consultarProceso = async (id: string): Promise<KiaiProcessDetail> => {
    const ctx = await resolveCtx();
    if (ctx.simulation) {
      Log.info("KIAI MOCK: consultar proceso", { id });
      return mockProcess("IN_PROGRESS", id);
    }
    return request<KiaiProcessDetail>("GET", `/api/SignatureProcess/${encodeURIComponent(id)}`, "consultar proceso");
  };

  const cancelarProceso = async (id: string): Promise<KiaiMessageResponse> => {
    const ctx = await resolveCtx();
    if (ctx.simulation) {
      Log.info("KIAI MOCK: cancelar proceso", { id });
      return { message: "Proceso cancelado correctamente. [MOCK]" };
    }
    return request<KiaiMessageResponse>("POST", `/api/SignatureProcess/${encodeURIComponent(id)}/cancel`, "cancelar proceso");
  };

  const descargar = async (id: string, ruta: string, operacion: string): Promise<KiaiDocumentResponse> => {
    const ctx = await resolveCtx();
    if (ctx.simulation) {
      throw new Error(`KIAI ${operacion}: no disponible en modo simulación`);
    }
    return request<KiaiDocumentResponse>("GET", `/api/SignatureProcess/${encodeURIComponent(id)}/${ruta}`, operacion);
  };

  const descargarDocumentoFirmado = (id: string) => descargar(id, "document/signed", "descargar documento firmado");
  const descargarAuditoria = (id: string) => descargar(id, "audit-trail-pdf", "descargar certificado de auditoría");

  return {
    get simulation() {
      // Con override de config: kiai.simulation / env===dev.
      // Sin override (jobs/runtime proveedor): flag plano KIAI_SIMULATION===true.
      if (config?.kiai) {
        return Boolean(config.kiai.simulation ?? (config.kiai.env === "dev"));
      }
      return process.env.KIAI_SIMULATION === "true";
    },
    getToken,
    crearProceso,
    consultarProceso,
    cancelarProceso,
    descargarDocumentoFirmado,
    descargarAuditoria
  };
};

export default apiKiai;
