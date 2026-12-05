export const API_PROVEEDOR_TIPO_AUTH = [
  "BASIC",
  "BEARER_TOKEN",
  "OAUTH2_PASSWORD",
  "API_KEY",
  "NONE"
] as const;

export const API_PROVEEDOR_AMBIENTE = ["development", "production"] as const;

export const API_ENDPOINT_METODOS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE"
] as const;

export type ApiProveedorTipoAuth = (typeof API_PROVEEDOR_TIPO_AUTH)[number];
export type ApiProveedorAmbiente = (typeof API_PROVEEDOR_AMBIENTE)[number];
export type ApiEndpointMetodo = (typeof API_ENDPOINT_METODOS)[number];
