import { createError } from "h3";
import prisma from "~~/lib/prisma";
import { Prisma } from "../../../prisma/generated/prisma/client";
import {
  enforceUnicoActivoPorCodigo,
  invalidateProveedorCache
} from "~~/server/services/proveedores/resolve-proveedor.service";

export type ApiProveedorListItem = {
  id: number
  codigo: string
  nombre: string
  host: string
  tipo_auth: string
  ambiente: string
  activo: boolean
  endpoints_count: number
  updated_at: string | null
};

export type ApiEndpointItem = {
  id: number
  codigo: string
  nombre: string
  url: string
  metodo: string
  activo: boolean
  client_id: string | null
  params: unknown | null
  body_estructura: unknown | null
  has_params: boolean
  has_body: boolean
  has_client_id: boolean
};

export type ApiProveedorDetail = {
  id: number
  codigo: string
  nombre: string
  host: string
  tipo_auth: string
  usuario: string | null
  has_password: boolean
  endpoint_token: string | null
  ambiente: string
  activo: boolean
  created_at: string | null
  updated_at: string | null
  endpoints: ApiEndpointItem[]
};

export type ProveedorWriteInput = {
  codigo: string
  nombre: string
  host: string
  tipo_auth: "BASIC" | "BEARER_TOKEN" | "OAUTH2_PASSWORD" | "API_KEY" | "NONE"
  usuario?: string | null
  password?: string | null
  endpoint_token?: string | null
  ambiente: "development" | "production"
  activo?: boolean
};

export type EndpointWriteInput = {
  codigo: string
  nombre: string
  url: string
  metodo?: string
  params?: unknown | null
  body_estructura?: unknown | null
  client_id?: string | null
  activo?: boolean
};

const toIso = (value: Date | null | undefined): string | null => {
  if (!value) return null;
  return value.toISOString();
};

const mapEndpoint = (ep: {
  id: bigint
  codigo: string
  nombre: string
  url: string
  metodo: string
  activo: boolean
  client_id: string | null
  params: Prisma.JsonValue
  body_estructura: Prisma.JsonValue
}): ApiEndpointItem => ({
  id: Number(ep.id),
  codigo: ep.codigo,
  nombre: ep.nombre,
  url: ep.url,
  metodo: ep.metodo,
  activo: ep.activo,
  client_id: ep.client_id,
  params: ep.params,
  body_estructura: ep.body_estructura,
  has_params: ep.params != null,
  has_body: ep.body_estructura != null,
  has_client_id: Boolean(ep.client_id)
});

const toJsonInput = (
  value: unknown | null | undefined
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.JsonNull;
  return value as Prisma.InputJsonValue;
};

const apiProveedoresService = () => {
  const listProveedores = async (params?: {
    busqueda?: string
    activo?: boolean
  }): Promise<{ items: ApiProveedorListItem[], total: number }> => {
    const where: {
      OR?: Array<Record<string, unknown>>
      activo?: boolean
    } = {};

    if (params?.activo !== undefined) {
      where.activo = params.activo;
    }

    const q = params?.busqueda?.trim();
    if (q) {
      where.OR = [
        { codigo: { contains: q } },
        { nombre: { contains: q } },
        { host: { contains: q } }
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.api_proveedor.findMany({
        where,
        orderBy: [{ nombre: "asc" }],
        include: {
          _count: { select: { endpoints: true } }
        }
      }),
      prisma.api_proveedor.count({ where })
    ]);

    const items: ApiProveedorListItem[] = rows.map(row => ({
      id: Number(row.id),
      codigo: row.codigo,
      nombre: row.nombre,
      host: row.host,
      tipo_auth: row.tipo_auth,
      ambiente: row.ambiente,
      activo: row.activo,
      endpoints_count: row._count.endpoints,
      updated_at: toIso(row.updated_at)
    }));

    return { items, total };
  };

  const getProveedorById = async (id: number): Promise<ApiProveedorDetail> => {
    const row = await prisma.api_proveedor.findUnique({
      where: { id },
      include: {
        endpoints: {
          orderBy: [{ nombre: "asc" }]
        }
      }
    });

    if (!row) {
      throw createError({ statusCode: 404, message: "Proveedor no encontrado" });
    }

    return {
      id: Number(row.id),
      codigo: row.codigo,
      nombre: row.nombre,
      host: row.host,
      tipo_auth: row.tipo_auth,
      usuario: row.usuario,
      has_password: Boolean(row.password),
      endpoint_token: row.endpoint_token,
      ambiente: row.ambiente,
      activo: row.activo,
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      endpoints: row.endpoints.map(mapEndpoint)
    };
  };

  const createProveedor = async (input: ProveedorWriteInput): Promise<ApiProveedorDetail> => {
    const codigo = input.codigo.trim().toUpperCase();
    const ambiente = input.ambiente;
    const existing = await prisma.api_proveedor.findUnique({
      where: { codigo_ambiente: { codigo, ambiente } }
    });
    if (existing) {
      throw createError({
        statusCode: 409,
        message: `Ya existe un proveedor ${codigo} en ambiente ${ambiente}`
      });
    }

    const now = new Date();
    const activo = input.activo ?? true;
    const created = await prisma.api_proveedor.create({
      data: {
        codigo,
        nombre: input.nombre.trim(),
        host: input.host.trim(),
        tipo_auth: input.tipo_auth,
        usuario: input.usuario?.trim() || null,
        password: input.password || null,
        endpoint_token: input.endpoint_token?.trim() || null,
        ambiente,
        activo,
        created_at: now,
        updated_at: now
      }
    });

    if (activo) {
      await enforceUnicoActivoPorCodigo(codigo, created.id);
    } else {
      invalidateProveedorCache(codigo);
    }

    return getProveedorById(Number(created.id));
  };

  const updateProveedor = async (
    id: number,
    input: Partial<ProveedorWriteInput>
  ): Promise<ApiProveedorDetail> => {
    const current = await prisma.api_proveedor.findUnique({ where: { id } });
    if (!current) {
      throw createError({ statusCode: 404, message: "Proveedor no encontrado" });
    }

    const nextCodigo = (input.codigo ?? current.codigo).trim().toUpperCase();
    const nextAmbiente = input.ambiente ?? current.ambiente;

    if (input.codigo !== undefined || input.ambiente !== undefined) {
      const clash = await prisma.api_proveedor.findFirst({
        where: {
          codigo: nextCodigo,
          ambiente: nextAmbiente,
          NOT: { id }
        }
      });
      if (clash) {
        throw createError({
          statusCode: 409,
          message: `Ya existe un proveedor ${nextCodigo} en ambiente ${nextAmbiente}`
        });
      }
    }

    const data: Prisma.api_proveedorUpdateInput = {
      updated_at: new Date()
    };

    if (input.codigo !== undefined) data.codigo = nextCodigo;
    if (input.nombre !== undefined) data.nombre = input.nombre.trim();
    if (input.host !== undefined) data.host = input.host.trim();
    if (input.tipo_auth !== undefined) data.tipo_auth = input.tipo_auth;
    if (input.usuario !== undefined) data.usuario = input.usuario?.trim() || null;
    if (input.endpoint_token !== undefined) {
      data.endpoint_token = input.endpoint_token?.trim() || null;
    }
    if (input.ambiente !== undefined) data.ambiente = input.ambiente;
    if (input.activo !== undefined) data.activo = input.activo;
    // Solo actualiza password si viene no vacío
    if (input.password !== undefined && input.password !== null && input.password !== "") {
      data.password = input.password;
    }

    await prisma.api_proveedor.update({ where: { id }, data });

    const willBeActive = input.activo !== undefined ? input.activo : current.activo;
    if (willBeActive) {
      await enforceUnicoActivoPorCodigo(nextCodigo, id);
    } else {
      invalidateProveedorCache(nextCodigo);
      if (current.codigo !== nextCodigo) {
        invalidateProveedorCache(current.codigo);
      }
    }

    return getProveedorById(id);
  };

  const createEndpoint = async (
    proveedorId: number,
    input: EndpointWriteInput
  ): Promise<ApiEndpointItem> => {
    const proveedor = await prisma.api_proveedor.findUnique({ where: { id: proveedorId } });
    if (!proveedor) {
      throw createError({ statusCode: 404, message: "Proveedor no encontrado" });
    }

    const codigo = input.codigo.trim();
    const clash = await prisma.api_endpoint.findFirst({
      where: { proveedor_id: proveedorId, codigo }
    });
    if (clash) {
      throw createError({
        statusCode: 409,
        message: "Ya existe un endpoint con ese código en este proveedor"
      });
    }

    const now = new Date();
    const paramsValue = toJsonInput(input.params ?? null);
    const bodyValue = toJsonInput(input.body_estructura ?? null);
    const created = await prisma.api_endpoint.create({
      data: {
        proveedor_id: proveedorId,
        codigo,
        nombre: input.nombre.trim(),
        url: input.url.trim(),
        metodo: (input.metodo || "POST").trim().toUpperCase(),
        ...(paramsValue !== undefined ? { params: paramsValue } : {}),
        ...(bodyValue !== undefined ? { body_estructura: bodyValue } : {}),
        client_id: input.client_id?.trim() || null,
        activo: input.activo ?? true,
        created_at: now,
        updated_at: now
      }
    });

    invalidateProveedorCache(proveedor.codigo);
    return mapEndpoint(created);
  };

  const updateEndpoint = async (
    proveedorId: number,
    endpointId: number,
    input: Partial<EndpointWriteInput>
  ): Promise<ApiEndpointItem> => {
    const current = await prisma.api_endpoint.findFirst({
      where: { id: endpointId, proveedor_id: proveedorId }
    });
    if (!current) {
      throw createError({ statusCode: 404, message: "Endpoint no encontrado" });
    }

    if (input.codigo !== undefined) {
      const codigo = input.codigo.trim();
      const clash = await prisma.api_endpoint.findFirst({
        where: {
          proveedor_id: proveedorId,
          codigo,
          NOT: { id: endpointId }
        }
      });
      if (clash) {
        throw createError({
          statusCode: 409,
          message: "Ya existe un endpoint con ese código en este proveedor"
        });
      }
    }

    const data: Prisma.api_endpointUpdateInput = {
      updated_at: new Date()
    };
    if (input.codigo !== undefined) data.codigo = input.codigo.trim();
    if (input.nombre !== undefined) data.nombre = input.nombre.trim();
    if (input.url !== undefined) data.url = input.url.trim();
    if (input.metodo !== undefined) data.metodo = input.metodo.trim().toUpperCase();
    if (input.client_id !== undefined) data.client_id = input.client_id?.trim() || null;
    if (input.activo !== undefined) data.activo = input.activo;
    if (input.params !== undefined) {
      data.params = toJsonInput(input.params);
    }
    if (input.body_estructura !== undefined) {
      data.body_estructura = toJsonInput(input.body_estructura);
    }

    const updated = await prisma.api_endpoint.update({
      where: { id: endpointId },
      data
    });

    const parent = await prisma.api_proveedor.findUnique({
      where: { id: proveedorId },
      select: { codigo: true }
    });
    if (parent) invalidateProveedorCache(parent.codigo);

    return mapEndpoint(updated);
  };

  const deleteEndpoint = async (proveedorId: number, endpointId: number): Promise<void> => {
    const current = await prisma.api_endpoint.findFirst({
      where: { id: endpointId, proveedor_id: proveedorId }
    });
    if (!current) {
      throw createError({ statusCode: 404, message: "Endpoint no encontrado" });
    }
    const parent = await prisma.api_proveedor.findUnique({
      where: { id: proveedorId },
      select: { codigo: true }
    });
    await prisma.api_endpoint.delete({ where: { id: endpointId } });
    if (parent) invalidateProveedorCache(parent.codigo);
  };

  return {
    listProveedores,
    getProveedorById,
    createProveedor,
    updateProveedor,
    createEndpoint,
    updateEndpoint,
    deleteEndpoint
  };
};

export default apiProveedoresService;
