import {
  endpointByCodigo,
  joinProveedorUrl,
  resolveProveedorActivo
} from "~~/server/services/proveedores/resolve-proveedor.service";
import { KIAI_AUTH_URL } from "~~/server/services/api-kiai";
import { loggerService } from "~~/server/utils/logger.service";
import type {
  KiaiPagareDetalle,
  KiaiPagareEmitirPayload,
  KiaiPagareFormatoDetalle,
  KiaiPagareFormatoResumen,
  KiaiPagareResumen,
  KiaiPagaresListarParams,
  KiaiPagaresListarResult
} from "~~/shared/types/kiai-pagares";

const Log = loggerService();

const DEFAULT_TOKEN_TTL_S = 60 * 60;
const TOKEN_MARGIN_MS = 60 * 1000;
const FORMATOS_CACHE_TTL_MS = 60 * 1000;

interface KiaiTokenResponse {
  access_token?: string;
  expires_in?: number;
}

interface KiaiProblemDetails {
  title?: string;
  detail?: string;
  message?: string;
  error?: string;
  error_description?: string;
  traceId?: string;
}

const tokenCache = new Map<string, { token: string; expiresAt: number }>();
const formatosListCache = new Map<string, { data: KiaiPagareFormatoResumen[]; expiresAt: number }>();
const formatoDetailCache = new Map<string, { data: KiaiPagareFormatoDetalle; expiresAt: number }>();

const kiaiAuthHostFromAmbiente = (amb: string) =>
  amb === "production" ? KIAI_AUTH_URL.pro : KIAI_AUTH_URL.dev;

const extractErrorMessage = (status: number, data: unknown, fallback: string): string => {
  const problem = (data && typeof data === "object" ? data : {}) as KiaiProblemDetails;
  if (status === 403) {
    return (
      problem.detail
      || problem.title
      || "La credencial de KIAI no tiene permiso pagares.consultar para consultar formatos."
    );
  }
  const base = problem.detail
    || problem.message
    || problem.error_description
    || problem.title
    || problem.error
    || fallback;
  return problem.traceId ? `${base} (traceId: ${problem.traceId})` : base;
};

const createKiaiError = (operacion: string, status: number, data: unknown, fallback: string) => {
  const msg = extractErrorMessage(status, data, fallback);
  const error = new Error(`KIAI Pagarés (${operacion}): ${msg}`) as Error & { statusCode?: number };
  error.statusCode = status || 502;
  return error;
};

const parseResponseBody = async (response: Response): Promise<unknown> => {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 500) };
  }
};

const apiKiaiPagares = () => {
  const resolveContext = async () => {
    const proveedor = await resolveProveedorActivo("KIAI");
    const tokenUrl = proveedor.endpoint_token
      || `${kiaiAuthHostFromAmbiente(proveedor.ambiente)}/api/oauth/token`;
    const clientId = proveedor.usuario || "";
    const clientSecret = proveedor.password || "";

    if (!proveedor.host) {
      throw createKiaiError("config", 500, null, `Falta host activo en api_proveedor (KIAI/${proveedor.ambiente})`);
    }
    if (!clientId || !clientSecret) {
      throw createKiaiError("config", 500, null, `Faltan credenciales en api_proveedor (KIAI/${proveedor.ambiente})`);
    }

    return {
      proveedor,
      tokenUrl,
      clientId,
      clientSecret,
      cacheKey: `${tokenUrl}|${clientId}`
    };
  };

  const getToken = async (force = false): Promise<string> => {
    const ctx = await resolveContext();
    const cached = tokenCache.get(ctx.cacheKey);
    if (!force && cached && cached.expiresAt - TOKEN_MARGIN_MS > Date.now()) {
      return cached.token;
    }

    const body = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: ctx.clientId,
      client_secret: ctx.clientSecret
    });

    const response = await fetch(ctx.tokenUrl, {
      method: "POST",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: body.toString()
    });

    const data = await parseResponseBody(response);
    if (!response.ok) {
      tokenCache.delete(ctx.cacheKey);
      throw createKiaiError("token", response.status, data, response.statusText);
    }

    const parsed = data as KiaiTokenResponse;
    if (!parsed?.access_token) {
      tokenCache.delete(ctx.cacheKey);
      throw createKiaiError("token", 502, data, "Respuesta sin access_token");
    }

    const ttl = Number(parsed.expires_in) > 0 ? Number(parsed.expires_in) : DEFAULT_TOKEN_TTL_S;
    tokenCache.set(ctx.cacheKey, {
      token: parsed.access_token,
      expiresAt: Date.now() + ttl * 1000
    });
    return parsed.access_token;
  };

  const getJson = async <T>(url: string, operacion: string): Promise<T> => {
    const send = async (token: string) => {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`
        }
      });
      const data = await parseResponseBody(response);
      if (!response.ok) {
        throw createKiaiError(operacion, response.status, data, response.statusText);
      }
      return data as T;
    };

    try {
      return await send(await getToken());
    } catch (e: unknown) {
      const status = (e as { statusCode?: number })?.statusCode;
      if (status === 401) {
        return await send(await getToken(true));
      }
      Log.error(`KIAI Pagarés ${operacion} falló`, e);
      throw e;
    }
  };

  const getBinary = async (url: string, operacion: string): Promise<{ buffer: Buffer; contentType: string }> => {
    const send = async (token: string) => {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/pdf",
          Authorization: `Bearer ${token}`
        }
      });
      if (!response.ok) {
        const data = await parseResponseBody(response);
        throw createKiaiError(operacion, response.status, data, response.statusText);
      }
      const arrayBuffer = await response.arrayBuffer();
      const contentType = response.headers.get("content-type") || "application/pdf";
      return { buffer: Buffer.from(arrayBuffer), contentType };
    };

    try {
      return await send(await getToken());
    } catch (e: unknown) {
      const status = (e as { statusCode?: number })?.statusCode;
      if (status === 401) {
        return await send(await getToken(true));
      }
      Log.error(`KIAI Pagarés ${operacion} falló`, e);
      throw e;
    }
  };

  const listarFormatos = async (forceRefresh = false): Promise<KiaiPagareFormatoResumen[]> => {
    const ctx = await resolveContext();
    const cached = formatosListCache.get(ctx.cacheKey);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const ep = endpointByCodigo(ctx.proveedor, "pagares_formatos");
    const path = ep?.url || "/api/v1/pagares/formatos";
    const url = joinProveedorUrl(ctx.proveedor.host, path);

    const data = await getJson<KiaiPagareFormatoResumen[]>(url, "listarFormatos");
    const list = Array.isArray(data) ? data : [];
    formatosListCache.set(ctx.cacheKey, {
      data: list,
      expiresAt: Date.now() + FORMATOS_CACHE_TTL_MS
    });
    return list;
  };

  const obtenerFormato = async (
    formatoId: string,
    forceRefresh = false
  ): Promise<KiaiPagareFormatoDetalle> => {
    const id = formatoId.trim();
    if (!id) {
      throw createKiaiError("obtenerFormato", 400, null, "ID de formato requerido");
    }

    const ctx = await resolveContext();
    const detailKey = `${ctx.cacheKey}|${id}`;
    const cached = formatoDetailCache.get(detailKey);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const ep = endpointByCodigo(ctx.proveedor, "pagares_formato");
    const template = ep?.url || "/api/v1/pagares/formatos/{formatoId}";
    const path = template.replace("{formatoId}", encodeURIComponent(id));
    const url = joinProveedorUrl(ctx.proveedor.host, path);

    const data = await getJson<KiaiPagareFormatoDetalle>(url, "obtenerFormato");
    formatoDetailCache.set(detailKey, {
      data,
      expiresAt: Date.now() + FORMATOS_CACHE_TTL_MS
    });
    return data;
  };

  const listarPagares = async (params: KiaiPagaresListarParams = {}): Promise<KiaiPagaresListarResult> => {
    const ctx = await resolveContext();
    const ep = endpointByCodigo(ctx.proveedor, "pagares_listar");
    const path = ep?.url || "/api/v1/pagares";
    const base = joinProveedorUrl(ctx.proveedor.host, path);

    const top = Math.min(100, Math.max(1, Number(params.top) || 20));
    const skip = Math.max(0, Number(params.skip) || 0);
    const query = new URLSearchParams();
    query.set("$top", String(top));
    query.set("$skip", String(skip));
    if (params.estado?.trim()) query.set("estado", params.estado.trim());
    if (params.buscar?.trim()) query.set("buscar", params.buscar.trim());

    const url = `${base}?${query.toString()}`;
    const data = await getJson<KiaiPagaresListarResult | KiaiPagareResumen[]>(url, "listarPagares");

    if (Array.isArray(data)) {
      return { value: data, count: data.length };
    }

    const value = Array.isArray(data?.value) ? data.value : [];
    const count = typeof data?.count === "number" ? data.count : value.length;
    return { value, count };
  };

  const obtenerPagare = async (pagareId: string): Promise<KiaiPagareDetalle> => {
    const id = pagareId.trim();
    if (!id) {
      throw createKiaiError("obtenerPagare", 400, null, "ID de pagaré requerido");
    }

    const ctx = await resolveContext();
    const ep = endpointByCodigo(ctx.proveedor, "pagares_detalle");
    const template = ep?.url || "/api/v1/pagares/{id}";
    const path = template.replace("{id}", encodeURIComponent(id));
    const url = joinProveedorUrl(ctx.proveedor.host, path);

    return await getJson<KiaiPagareDetalle>(url, "obtenerPagare");
  };

  const descargarPdfPagare = async (
    pagareId: string
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> => {
    const id = pagareId.trim();
    if (!id) {
      throw createKiaiError("descargarPdfPagare", 400, null, "ID de pagaré requerido");
    }

    const ctx = await resolveContext();
    const ep = endpointByCodigo(ctx.proveedor, "pagares_pdf");
    const template = ep?.url || "/api/v1/pagares/{id}/pdf";
    const path = template.replace("{id}", encodeURIComponent(id));
    const url = joinProveedorUrl(ctx.proveedor.host, path);

    const { buffer, contentType } = await getBinary(url, "descargarPdfPagare");
    return {
      buffer,
      contentType,
      filename: `pagare-${id}.pdf`
    };
  };

  const postJson = async <T>(
    url: string,
    body: unknown,
    operacion: string
  ): Promise<{ data: T; status: number }> => {
    const send = async (token: string) => {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });
      const data = await parseResponseBody(response);
      if (!response.ok) {
        throw createKiaiError(operacion, response.status, data, response.statusText);
      }
      return { data: data as T, status: response.status };
    };

    try {
      return await send(await getToken());
    } catch (e: unknown) {
      const status = (e as { statusCode?: number })?.statusCode;
      if (status === 401) {
        return await send(await getToken(true));
      }
      Log.error(`KIAI Pagarés ${operacion} falló`, e);
      throw e;
    }
  };

  const emitirPagare = async (
    payload: KiaiPagareEmitirPayload
  ): Promise<{ pagare: KiaiPagareDetalle; idempotente: boolean }> => {
    const ctx = await resolveContext();
    const ep = endpointByCodigo(ctx.proveedor, "pagares_emitir");
    const path = ep?.url || "/api/v1/pagares";
    const url = joinProveedorUrl(ctx.proveedor.host, path);

    const { data, status } = await postJson<KiaiPagareDetalle>(url, payload, "emitirPagare");
    return {
      pagare: data,
      idempotente: status === 200
    };
  };

  return {
    listarFormatos,
    obtenerFormato,
    listarPagares,
    obtenerPagare,
    descargarPdfPagare,
    emitirPagare
  };
};

export default apiKiaiPagares;
