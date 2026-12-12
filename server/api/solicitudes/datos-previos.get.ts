import type { H3Event } from "h3";
import { defineEventHandler, setResponseStatus } from "h3";
import prisma from "~~/lib/prisma";
import { CustomResponse } from "~~/server/utils/customResponse";

interface ReferenciaRaw {
  nombre_apellidos?: string;
  celular?: string;
  telefono?: string;
  parentesco?: string;
  direccion?: string;
  ciudad?: string;
}

const sanitizarReferencias = (lista: unknown): ReferenciaRaw[] => {
  if (!Array.isArray(lista)) return [];
  return lista
    .filter((item): item is ReferenciaRaw => !!item && typeof item === "object")
    .filter((r) => Boolean(r.nombre_apellidos?.trim() || r.celular?.trim()))
    .map((r) => ({
      nombre_apellidos: r.nombre_apellidos?.trim() || "",
      celular: r.celular?.trim() || "",
      ...(r.telefono ? { telefono: r.telefono.trim() } : {}),
      ...(r.parentesco ? { parentesco: r.parentesco.trim() } : {}),
      ...(r.direccion ? { direccion: r.direccion.trim() } : {}),
      ...(r.ciudad ? { ciudad: r.ciudad.trim() } : {})
    }));
};

export default defineEventHandler(async (event: H3Event) => {
  try {
    const session = await getUserSession(event).catch(() => null);
    const username = session?.user?.username;

    if (!username) {
      setResponseStatus(event, 401);
      return CustomResponse.error("No hay sesión activa", "Error de autenticación");
    }

    const ultima = await prisma.solicitudes_credito.findFirst({
      where: { owner_username: username },
      orderBy: { created_at: "desc" },
      include: {
        solicitud_solicitante: {
          select: { fecha_expedicion: true },
          take: 1
        },
        solicitud_payload: {
          select: { referencias: true },
          orderBy: { version: "desc" },
          take: 1
        }
      }
    });

    if (!ultima) {
      return CustomResponse.success(null, "Sin solicitudes previas");
    }

    const fechaExp = ultima.solicitud_solicitante?.[0]?.fecha_expedicion;
    const fecha_expedicion = fechaExp instanceof Date
      ? fechaExp.toISOString().slice(0, 10)
      : typeof fechaExp === "string"
        ? fechaExp.slice(0, 10)
        : null;

    const rawRefs = ultima.solicitud_payload?.[0]?.referencias as {
      familiares?: unknown;
      personales?: unknown;
    } | null | undefined;

    return CustomResponse.success({
      numero_solicitud: ultima.numero_solicitud,
      fecha_expedicion,
      referencias: {
        familiares: sanitizarReferencias(rawRefs?.familiares),
        personales: sanitizarReferencias(rawRefs?.personales)
      }
    });
  } catch (error: unknown) {
    const err = error as { message?: string };
    console.error("Error al consultar datos previos de solicitud:", error);
    setResponseStatus(event, 500);
    return CustomResponse.error(
      err?.message || "Error al consultar datos previos",
      "Error interno"
    );
  }
});
