import { ofetch } from "ofetch";
import { loggerService } from "~~/server/utils/logger.service";
import {
  endpointByCodigo,
  joinProveedorUrl,
  resolveProveedorActivo
} from "~~/server/services/proveedores/resolve-proveedor.service";

interface FetchError {
  statusCode?: number
  data?: { error: string }
  message?: string
  response?: { status?: number }
}

const apiFlaskPdf = () => {
  const Log = loggerService();

  const getBasicToken = async (): Promise<string | { error: string }> => {
    try {
      const p = await resolveProveedorActivo("FLASKPDF");
      if (!p.usuario || !p.password) {
        throw createError({
          statusCode: 401,
          message: "Basic user or password not configured in api_proveedor (FLASKPDF)"
        });
      }
      return Buffer.from(`${p.usuario}:${p.password}`).toString("base64");
    } catch (e: unknown) {
      const err = e as FetchError;
      if (err?.data && typeof err.data === "object") {
        return err.data;
      }

      return {
        error:
          err?.data?.error || err?.message || "Error conectando con FLASKPDF API"
      };
    }
  };

  const postJson = async <T>(
    path: string,
    body: Record<string, unknown>,
    opts?: {
      auth?: boolean
      headers?: Record<string, string>
    }
  ) => {
    const p = await resolveProveedorActivo("FLASKPDF");
    const headers: Record<string, string> = {
      ...(opts?.headers || {})
    };
    const token = await getBasicToken();

    if (typeof token !== "string") {
      throw createError({
        statusCode: 401,
        message: "Bad token no valid",
        data: token
      });
    }

    if (opts?.auth) {
      Object.assign(headers, {
        "Authorization": `Basic ${token}`,
        "Content-Type": "application/json",
        "Accept": "application/json"
      });
    }

    const fullUrl = joinProveedorUrl(p.host, path);

    await Log.info("Flask PDF: enviando POST", {
      ambiente: p.ambiente,
      url: fullUrl,
      body
    });

    return await ofetch<T>(fullUrl, {
      method: "POST",
      headers,
      body
    });
  };

  const generatePdf = async <T>(data: Record<string, unknown>): Promise<T> => {
    const p = await resolveProveedorActivo("FLASKPDF");
    const ep = endpointByCodigo(p, "generate_pdf");
    const path = ep?.url || "creditos/v2/generate-pdf";
    return await postJson<T>(path, data, { auth: true });
  };

  return {
    getBasicToken,
    postJson,
    generatePdf
  };
};

export default apiFlaskPdf;
