import { ofetch } from "ofetch";
import {
  joinProveedorUrl,
  resolveProveedorActivo,
  type ResolvedProveedor
} from "~~/server/services/proveedores/resolve-proveedor.service";

interface FetchError {
  statusCode?: number
  data?: { error: string }
  message?: string
  response?: { status?: number }
}

const apiSisuweb = () => {
  const load = (): Promise<ResolvedProveedor> => resolveProveedorActivo("SISU");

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
            message: "Basic user or password not configured in api_proveedor (SISU)"
          });
        }
        return Buffer.from(`${p.usuario}:${p.password}`).toString("base64");
      }

      const tokenEp = p.endpoints.find(e => e.codigo === "token");
      const tokenUrl = p.endpoint_token
        || (tokenEp ? joinProveedorUrl(p.host, tokenEp.url) : joinProveedorUrl(p.host, "token"));

      const clientId = tokenEp?.client_id || p.usuario;
      const dataToken = await ofetch(tokenUrl, {
        method: "POST",
        body: {
          client_id: clientId,
          password: p.password
        }
      });

      if (dataToken.success) {
        return dataToken.token;
      }

      return dataToken;
    } catch (e: unknown) {
      const err = e as FetchError;
      if (err?.data && typeof err.data === "object") {
        return err.data;
      }

      return {
        error:
          err?.data?.error || err?.message || "Error conectando con SISUWEB API"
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
    const headers: Record<string, string> = { ...(opts?.headers || {}) };
    const token = await getToken();

    if (typeof token !== "string") {
      throw createError({
        statusCode: 401,
        message: "Bad token no valid",
        data: token
      });
    }

    if (opts?.auth) {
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
  ) => withAuth<T>("GET", path, undefined, opts);

  const postJson = async <T>(
    path: string,
    body: Record<string, unknown>,
    opts?: { auth?: boolean, headers?: Record<string, string> }
  ) => withAuth<T>("POST", path, body, opts);

  const putJson = async <T>(
    path: string,
    body: Record<string, unknown>,
    opts?: { auth?: boolean, headers?: Record<string, string> }
  ) => withAuth<T>("PUT", path, body, opts);

  const deleteJson = async <T>(
    path: string,
    opts?: { auth?: boolean, headers?: Record<string, string> }
  ) => withAuth<T>("DELETE", path, undefined, opts);

  return {
    getToken,
    getJson,
    postJson,
    putJson,
    deleteJson
  };
};

export default apiSisuweb;
