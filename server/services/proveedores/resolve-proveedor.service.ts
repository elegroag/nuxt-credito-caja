/**
 * Resuelve el proveedor API activo por código de servicio (SISU, KIAI, …).
 * Fuente de verdad: tabla `api_proveedor` (activo=true). Cache en memoria con TTL corto.
 */
import { createError } from "h3";
import prisma from "~~/lib/prisma";
import type {
  api_endpoint,
  api_proveedor,
  api_proveedor_ambiente,
  api_proveedor_tipo_auth
} from "../../../prisma/generated/prisma/client";

export type ResolvedEndpoint = {
  codigo: string
  nombre: string
  url: string
  metodo: string
  client_id: string | null
  params: unknown
  body_estructura: unknown
};

export type ResolvedProveedor = {
  id: bigint
  codigo: string
  nombre: string
  host: string
  tipo_auth: api_proveedor_tipo_auth
  usuario: string | null
  password: string | null
  endpoint_token: string | null
  ambiente: api_proveedor_ambiente
  endpoints: ResolvedEndpoint[]
};

type CacheEntry = {
  at: number
  value: ResolvedProveedor | null
};

const CACHE_TTL_MS = 30_000;
const cache = new Map<string, CacheEntry>();

const toResolved = (
  row: api_proveedor & { endpoints: api_endpoint[] }
): ResolvedProveedor => ({
  id: row.id,
  codigo: row.codigo,
  nombre: row.nombre,
  host: row.host.replace(/\/$/, ""),
  tipo_auth: row.tipo_auth,
  usuario: row.usuario,
  password: row.password,
  endpoint_token: row.endpoint_token,
  ambiente: row.ambiente,
  endpoints: row.endpoints
    .filter(e => e.activo)
    .map(e => ({
      codigo: e.codigo,
      nombre: e.nombre,
      url: e.url,
      metodo: e.metodo,
      client_id: e.client_id,
      params: e.params,
      body_estructura: e.body_estructura
    }))
});

export function invalidateProveedorCache(codigo?: string): void {
  if (!codigo) {
    cache.clear();
    return;
  }
  const key = codigo.toUpperCase();
  cache.delete(key);
  cache.delete(`${key}:any`);
}

/** Deja un solo activo por codigo; `keepId` es el que permanece activo. */
export async function enforceUnicoActivoPorCodigo(
  codigo: string,
  keepId: bigint | number
): Promise<void> {
  await prisma.api_proveedor.updateMany({
    where: {
      codigo,
      activo: true,
      NOT: { id: BigInt(keepId) }
    },
    data: { activo: false, updated_at: new Date() }
  });
  invalidateProveedorCache(codigo);
}

export async function resolveProveedorActivo(
  codigo: string
): Promise<ResolvedProveedor> {
  return resolveProveedor(codigo, { allowInactive: false });
}

/**
 * Resuelve proveedor por codigo.
 * - Por defecto solo `activo=true`.
 * - Con `allowInactive: true` (p. ej. FIRMAPLUS en desuso): prefiere activo;
 *   si no hay, toma cualquier fila del codigo.
 */
export async function resolveProveedor(
  codigo: string,
  opts?: { allowInactive?: boolean }
): Promise<ResolvedProveedor> {
  const key = codigo.trim().toUpperCase();
  const allowInactive = opts?.allowInactive === true;
  const cacheKey = allowInactive ? `${key}:any` : key;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && now - hit.at < CACHE_TTL_MS) {
    if (!hit.value) {
      throw createError({
        statusCode: 503,
        statusMessage: allowInactive
          ? `Proveedor ${key} no existe en api_proveedor`
          : `Proveedor ${key} no tiene ninguna fila activa en api_proveedor`
      });
    }
    return hit.value;
  }

  let rows = await prisma.api_proveedor.findMany({
    where: { codigo: key, activo: true },
    include: { endpoints: true },
    orderBy: { id: "asc" }
  });

  if (rows.length === 0 && allowInactive) {
    rows = await prisma.api_proveedor.findMany({
      where: { codigo: key },
      include: { endpoints: true },
      orderBy: [{ ambiente: "desc" }, { id: "asc" }]
    });
  }

  if (rows.length === 0) {
    cache.set(cacheKey, { at: now, value: null });
    throw createError({
      statusCode: 503,
      statusMessage: allowInactive
        ? `Proveedor ${key} no existe en api_proveedor`
        : `Proveedor ${key} no tiene ninguna fila activa en api_proveedor`
    });
  }

  if (rows.length > 1 && rows.every(r => r.activo)) {
    const [primary, ...rest] = rows;
    await prisma.api_proveedor.updateMany({
      where: { id: { in: rest.map(r => r.id) } },
      data: { activo: false, updated_at: new Date() }
    });
    const resolved = toResolved(primary!);
    cache.set(cacheKey, { at: now, value: resolved });
    cache.set(key, { at: now, value: resolved });
    return resolved;
  }

  const resolved = toResolved(rows[0]!);
  cache.set(cacheKey, { at: now, value: resolved });
  if (resolved && rows[0]?.activo) {
    cache.set(key, { at: now, value: resolved });
  }
  return resolved;
}

export function endpointByCodigo(
  proveedor: ResolvedProveedor,
  codigoEndpoint: string
): ResolvedEndpoint | undefined {
  return proveedor.endpoints.find(e => e.codigo === codigoEndpoint);
}

/** Une host + path relativo del catálogo (o path libre). */
export function joinProveedorUrl(host: string, path: string): string {
  const base = host.replace(/\/$/, "");
  const rel = path.replace(/^\//, "");
  if (/^https?:\/\//i.test(path)) return path;
  return `${base}/${rel}`;
}
