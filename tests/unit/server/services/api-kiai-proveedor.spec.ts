/**
 * api-kiai con fuente api_proveedor (sin override .env / runtimeConfig).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const resolveMock = vi.fn();

vi.mock("~~/server/utils/logger.service", () => ({
  loggerService: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() })
}));

vi.mock("~~/server/services/proveedores/resolve-proveedor.service", () => ({
  resolveProveedorActivo: (...args: unknown[]) => resolveMock(...args)
}));

import apiKiai from "~~/server/services/api-kiai";

const fetchMock = vi.fn();
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("apiKiai vía api_proveedor", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    resolveMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("con KIAI_SIMULATION=false usa host/usuario/password del proveedor", async () => {
    vi.stubEnv("KIAI_SIMULATION", "false");
    resolveMock.mockResolvedValue({
      id: 1n,
      codigo: "KIAI",
      nombre: "KIAI",
      host: "https://firmas.example",
      tipo_auth: "OAUTH2",
      usuario: "kiai_live_x",
      password: "ksc_secret",
      endpoint_token: "https://usuarios.example/api/oauth/token",
      ambiente: "production",
      endpoints: []
    });

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ access_token: "tok-p", expires_in: 3600 }))
      .mockResolvedValueOnce(jsonResponse({ id: "proc-1", status: "IN_PROGRESS" }, 201));

    const api = apiKiai();
    expect(api.simulation).toBe(false);

    const result = await api.crearProceso({
      processName: "T",
      signatureMethod: "CLICK",
      isSendByEmail: true,
      base64Document: "JVBERi0=",
      signers: [{ firstName: "A", lastName: "B", email: "a@b.co", signingOrder: 1 }]
    });

    expect(result.id).toBe("proc-1");
    expect(String(fetchMock.mock.calls[0]![0])).toBe("https://usuarios.example/api/oauth/token");
    expect(JSON.parse(String((fetchMock.mock.calls[0]![1] as RequestInit).body))).toEqual({
      grant_type: "client_credentials",
      client_id: "kiai_live_x",
      client_secret: "ksc_secret"
    });
    expect(String(fetchMock.mock.calls[1]![0])).toContain("https://firmas.example/api/SignatureProcess/create");
  });

  it("con KIAI_SIMULATION=true no llama a KIAI aunque haya proveedor", async () => {
    vi.stubEnv("KIAI_SIMULATION", "true");
    resolveMock.mockResolvedValue({
      id: 1n,
      codigo: "KIAI",
      nombre: "KIAI",
      host: "https://firmas.example",
      tipo_auth: "OAUTH2",
      usuario: "kiai_live_x",
      password: "ksc_secret",
      endpoint_token: "https://usuarios.example/api/oauth/token",
      ambiente: "production",
      endpoints: []
    });

    const api = apiKiai();
    expect(api.simulation).toBe(true);
    const proceso = await api.crearProceso({
      processName: "T",
      signatureMethod: "CLICK",
      isSendByEmail: true,
      base64Document: "JVBERi0=",
      signers: [{ firstName: "A", lastName: "B", email: "a@b.co", signingOrder: 1 }]
    });
    expect(proceso.id).toMatch(/^MOCK-/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falla si KIAI_SIMULATION=false y el proveedor no tiene credenciales", async () => {
    vi.stubEnv("KIAI_SIMULATION", "false");
    resolveMock.mockResolvedValue({
      id: 1n,
      codigo: "KIAI",
      nombre: "KIAI",
      host: "https://firmas.example",
      tipo_auth: "OAUTH2",
      usuario: "",
      password: "",
      endpoint_token: null,
      ambiente: "production",
      endpoints: []
    });

    await expect(apiKiai().getToken()).rejects.toThrow(/api_proveedor/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
