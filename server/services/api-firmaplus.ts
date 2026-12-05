import { createError } from "h3";
import { ofetch } from "ofetch";
import { loggerService } from "~~/server/utils/logger.service";
import {
  joinProveedorUrl,
  resolveProveedor,
  type ResolvedProveedor
} from "~~/server/services/proveedores/resolve-proveedor.service";

/** Override opcional solo para tests. */
export interface ApiFirmaRuntimeConfig {
  apiFIRMA: {
    env: string
    simulation?: boolean
    url_pro: string
    url_dev: string
    type_auth: string
    basic_user: string
    basic_password: string
    client_id: string | null
    password: string | null
  }
}

const Log = loggerService();

interface TokenResponse {
  success?: boolean
  token?: string
  error?: string
}

interface FetchError {
  statusCode?: number
  data?: TokenResponse | { error: string }
  message?: string
  response?: { status?: number }
}

interface FirmaPlusSignerResponse {
  Code: string
  Data?: {
    NroSolicitud?: string
    Fecha?: string
    Link?: string
  }
  Message?: string
}

const getMockResponse = (path: string, body?: Record<string, unknown>): FirmaPlusSignerResponse => {
  const timestamp = Date.now();
  const now = new Date();
  const fechaFormateada = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;

  if (path === "signer") {
    const firmantes = body?.Firmantes as Array<{ Identificacion?: string, Nombre?: string }> | undefined;
    Log.info("FirmaPlus MOCK (dev): signer", {
      nota: body?.Nota,
      firmantesCount: firmantes?.length ?? 0,
      firmantes: firmantes?.map(f => ({ identificacion: f.Identificacion, nombre: f.Nombre })) ?? []
    });
    return {
      Code: "1",
      Data: {
        NroSolicitud: `MOCK-${timestamp}`,
        Fecha: fechaFormateada,
        Link: `http://localhost/FirmaPlus/mock-${timestamp}`
      },
      Message: "Documentos y registros guardados. [MOCK]"
    };
  }

  if (path.startsWith("consultarsolicitud")) {
    const solicitudId = path.split("/").pop();
    Log.info("FirmaPlus MOCK (dev): consultarsolicitud", { solicitudId });
    return {
      Code: "1",
      Data: {
        NroSolicitud: solicitudId || `MOCK-${timestamp}`,
        Fecha: fechaFormateada,
        Link: `http://localhost/FirmaPlus/mock-${timestamp}`
      },
      Message: "Solicitud consultada exitosamente. [MOCK]"
    };
  }

  if (path === "cancelarsolicitud") {
    Log.info("FirmaPlus MOCK (dev): cancelarsolicitud", { body });
    return {
      Code: "1",
      Message: "Solicitud cancelada exitosamente. [MOCK]"
    };
  }

  Log.warn("FirmaPlus MOCK (dev): endpoint no reconhecido", { path });
  return {
    Code: "0",
    Message: "Endpoint no reconocido. [MOCK]"
  };
};

const fromOverride = (config: ApiFirmaRuntimeConfig): ResolvedProveedor => {
  const env = config.apiFIRMA.env;
  const host = env === "pro" ? config.apiFIRMA.url_pro : config.apiFIRMA.url_dev;
  return {
    id: BigInt(0),
    codigo: "FIRMAPLUS",
    nombre: "FirmaPlus (override)",
    host: host.replace(/\/$/, ""),
    tipo_auth: config.apiFIRMA.type_auth?.toLowerCase().includes("basic")
      ? "BASIC"
      : "BEARER_TOKEN",
    usuario: config.apiFIRMA.basic_user || null,
    password: config.apiFIRMA.basic_password || config.apiFIRMA.password || null,
    endpoint_token: `${host}/token`,
    ambiente: env === "pro" ? "production" : "development",
    endpoints: []
  };
};

const apiFirmaPlus = (configOverride?: ApiFirmaRuntimeConfig) => {
  const load = async (): Promise<ResolvedProveedor> => {
    if (configOverride?.apiFIRMA) return fromOverride(configOverride);
    // Permite leer BD aunque esté inactivo (legado / desuso).
    return resolveProveedor("FIRMAPLUS", { allowInactive: true });
  };

  const isSimulation = async (p: ResolvedProveedor): Promise<boolean> => {
    if (configOverride?.apiFIRMA?.simulation !== undefined) {
      return Boolean(configOverride.apiFIRMA.simulation);
    }
    const flag = process.env.API_FIRMA_SIMULATION;
    if (flag === "true") return true;
    if (flag === "false") return false;
    return p.ambiente === "development";
  };

  const authHeader = (typeAuth: string, accessToken: string) => ({
    "Authorization": `${typeAuth} ${accessToken}`,
    "Content-Type": "application/json",
    "Accept": "application/json"
  });

  const getToken = async (): Promise<string | { error: string }> => {
    try {
      const p = await load();
      const typeAuth = p.tipo_auth === "BASIC" ? "Basic" : String(p.tipo_auth);

      if (p.tipo_auth === "BASIC") {
        if (!p.usuario || !p.password) {
          throw createError({
            statusCode: 401,
            message: "Basic user or password not configured in api_proveedor (FIRMAPLUS)"
          });
        }
        return Buffer.from(`${p.usuario}:${p.password}`).toString("base64");
      }

      const tokenUrl = p.endpoint_token || joinProveedorUrl(p.host, "token");
      const tokenEp = p.endpoints.find(e => e.codigo === "token");
      const dataToken = await ofetch(tokenUrl, {
        method: "POST",
        body: {
          client_id: tokenEp?.client_id || p.usuario,
          password: p.password
        }
      });

      if (dataToken.success && dataToken.token) {
        return dataToken.token;
      }
      return { error: dataToken.error || "Error al obtener token" };
    } catch (e: unknown) {
      const err = e as FetchError;
      if (err?.data && typeof err.data === "object") {
        if ("error" in err.data && typeof err.data.error === "string") {
          return { error: err.data.error };
        }
        return { error: "Error desconocido" };
      }

      return {
        error:
          err?.data && "error" in (err.data as object)
            ? String((err.data as { error?: string }).error)
            : err?.message || "Error conectando con FirmaPlus API"
      };
    }
  };

  const withAuth = async <T>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    body?: Record<string, unknown>,
    opts?: { auth?: boolean, headers?: Record<string, string> }
  ): Promise<T> => {
    const p = await load();
    if (await isSimulation(p)) {
      return getMockResponse(path, body) as T;
    }

    const headers: Record<string, string> = { ...(opts?.headers || {}) };
    if (opts?.auth || method !== "POST") {
      const token = await getToken();
      if (typeof token !== "string") {
        throw createError({
          statusCode: 401,
          message: "Bad token no valid",
          data: token
        });
      }
      const typeAuth = p.tipo_auth === "BASIC" ? "Basic" : String(p.tipo_auth);
      Object.assign(headers, authHeader(typeAuth, token));
    } else if (opts?.auth) {
      const token = await getToken();
      if (typeof token !== "string") {
        throw createError({
          statusCode: 401,
          message: "Bad token no valid",
          data: token
        });
      }
      const typeAuth = p.tipo_auth === "BASIC" ? "Basic" : String(p.tipo_auth);
      Object.assign(headers, authHeader(typeAuth, token));
    }

    return await ofetch<T>(joinProveedorUrl(p.host, path), {
      method,
      headers,
      ...(body !== undefined ? { body } : {})
    });
  };

  const getJson = async <T>(
    path: string,
    opts?: { auth?: boolean, headers?: Record<string, string> }
  ) => withAuth<T>("GET", path, undefined, opts ?? { auth: true });

  const postJson = async <T>(
    path: string,
    body: Record<string, unknown>,
    opts?: { auth?: boolean, headers?: Record<string, string> }
  ) => {
    const p = await load();
    if (await isSimulation(p)) {
      return getMockResponse(path, body) as T;
    }

    const headers: Record<string, string> = { ...(opts?.headers || {}) };
    if (opts?.auth) {
      const token = await getToken();
      if (typeof token !== "string") {
        throw createError({
          statusCode: 401,
          message: "Bad token no valid",
          data: token
        });
      }
      const typeAuth = p.tipo_auth === "BASIC" ? "Basic" : String(p.tipo_auth);
      Object.assign(headers, authHeader(typeAuth, token));
    }

    return await ofetch<T>(joinProveedorUrl(p.host, path), {
      method: "POST",
      headers,
      body
    });
  };

  const putJson = async <T>(
    path: string,
    body: Record<string, unknown>,
    opts?: { auth?: boolean, headers?: Record<string, string> }
  ) => withAuth<T>("PUT", path, body, opts ?? { auth: true });

  const deleteJson = async <T>(
    path: string,
    opts?: { auth?: boolean, headers?: Record<string, string> }
  ) => withAuth<T>("DELETE", path, undefined, opts ?? { auth: true });

  const getEndpoints = () => [
    { method: "POST", endpoint: "signer" },
    { method: "POST", endpoint: "generarsolicitud" },
    { method: "POST", endpoint: "certificar" },
    { method: "GET", endpoint: "consultarsolicitud/{id}" },
    { method: "PUT", endpoint: "cancelarsolicitud" }
  ];

  return {
    getToken,
    getJson,
    postJson,
    putJson,
    deleteJson,
    getEndpoints
  };
};

export default apiFirmaPlus;
