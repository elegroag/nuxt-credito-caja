import { createError } from "h3";
import prisma from "~~/lib/prisma";
import apiKiaiPagares from "~~/server/services/api-kiai-pagares";
import { sincronizarPagareEmitido } from "~~/server/services/firma/sincronizar-pagare.service";
import { loggerService } from "~~/server/utils/logger.service";
import {
  KIAI_PAGARE_ESTADOS_VIGENTES,
  type KiaiPagareDetalle,
  type KiaiPagareEmitirFirmante,
  type KiaiPagareFormatoCasilla,
  type PagareEmitidoLocal
} from "~~/shared/types/kiai-pagares";

const Log = loggerService();

interface FirmanteRow {
  id: bigint;
  orden: number;
  tipo: string;
  nombre_completo: string;
  numero_documento: string;
  email: string;
  rol: string;
  telefono: string | null;
  codigo_pais: string | null;
}

const mapPagareLocal = (row: {
  id: bigint;
  solicitud_id: string;
  kiai_pagare_id: string;
  referencia: string;
  formato_id: string;
  formato_nombre: string | null;
  estado: string;
  numero: number | null;
  nombre: string | null;
  metodo_firma: string | null;
  emitido_por: string | null;
  ultima_consulta?: Date | null;
  documento_pdf_ruta?: string | null;
  documento_descargado_en?: Date | null;
  created_at: Date | null;
  updated_at: Date | null;
  respuesta: unknown;
}): PagareEmitidoLocal => ({
  id: String(row.id),
  solicitud_id: row.solicitud_id,
  kiai_pagare_id: row.kiai_pagare_id,
  referencia: row.referencia,
  formato_id: row.formato_id,
  formato_nombre: row.formato_nombre,
  estado: row.estado,
  numero: row.numero,
  nombre: row.nombre,
  metodo_firma: row.metodo_firma,
  emitido_por: row.emitido_por,
  ultima_consulta: row.ultima_consulta?.toISOString() ?? null,
  documento_pdf_ruta: row.documento_pdf_ruta ?? null,
  documento_descargado_en: row.documento_descargado_en?.toISOString() ?? null,
  created_at: row.created_at?.toISOString() ?? null,
  updated_at: row.updated_at?.toISOString() ?? null,
  respuesta: (row.respuesta as KiaiPagareDetalle | null) ?? null
});

const splitNombre = (nombreCompleto: string): { nombre: string; apellido?: string } => {
  const parts = nombreCompleto.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { nombre: parts[0] || nombreCompleto.trim() };
  }
  const [nombre, ...rest] = parts;
  return { nombre: nombre || nombreCompleto.trim(), apellido: rest.join(" ") };
};

const toKiaiFirmante = (f: FirmanteRow, casilla: string): KiaiPagareEmitirFirmante => {
  const { nombre, apellido } = splitNombre(f.nombre_completo);
  const out: KiaiPagareEmitirFirmante = {
    casilla,
    nombre,
    correo: f.email.trim()
  };
  if (apellido) out.apellido = apellido;
  if (f.numero_documento?.trim()) out.documento = f.numero_documento.trim();
  if (f.telefono?.trim()) out.celular = f.telefono.trim();
  return out;
};

const esRolDeudor = (rol: string | null | undefined) => {
  const r = (rol || "").toUpperCase();
  return r === "SOLICITANTE" || r === "DEUDOR" || r === "TITULAR";
};

const esRolCodeudor = (rol: string | null | undefined) => {
  const r = (rol || "").toUpperCase();
  return r.includes("CODEUDOR") || r.includes("CO-DEUDOR") || r.includes("GARANTE") || r.includes("AVAL");
};

const esCasillaDeudor = (c: KiaiPagareFormatoCasilla) =>
  c.rol?.toUpperCase() === "DEUDOR" || c.clave.toLowerCase() === "deudor";

/**
 * Mapeo de negocio: deudor = solicitante del crédito; casillas CODEUDOR = codeudores asociados.
 * No exige igualdad entre cantidad de firmantes de la solicitud y casillas del formato:
 * se envía una persona por casilla del formato (requisito KIAI).
 */
export const mapearFirmantesACasillas = (
  firmantes: FirmanteRow[],
  casillas: KiaiPagareFormatoCasilla[]
): { ok: true; firmantes: KiaiPagareEmitirFirmante[] } | { ok: false; message: string } => {
  if (firmantes.length === 0) {
    return { ok: false, message: "La solicitud no tiene firmantes registrados." };
  }

  const deudorIdx = firmantes.findIndex((f) => esRolDeudor(f.rol));
  const deudor = firmantes[deudorIdx >= 0 ? deudorIdx : 0]!;
  const codeudores = firmantes.filter(
    (f) => f.id !== deudor.id && (esRolCodeudor(f.rol) || !esRolDeudor(f.rol))
  );

  if (!deudor.email?.trim()) {
    return {
      ok: false,
      message: "El solicitante (deudor) debe tener correo electrónico para emitir el pagaré."
    };
  }

  // Sin casillas en el formato: solo deudor
  if (casillas.length === 0) {
    return { ok: true, firmantes: [toKiaiFirmante(deudor, "deudor")] };
  }

  const casillaDeudorIdx = casillas.findIndex(esCasillaDeudor);
  const casillaDeudor = casillas[casillaDeudorIdx >= 0 ? casillaDeudorIdx : 0]!;
  const casillasCodeudor = casillas.filter((c) => c.clave !== casillaDeudor.clave);

  if (casillasCodeudor.length > codeudores.length) {
    return {
      ok: false,
      message: `El formato requiere ${casillasCodeudor.length} codeudor(es) (${casillasCodeudor.map((c) => c.clave).join(", ")}), pero la solicitud solo tiene ${codeudores.length}.`
    };
  }

  const codeudoresSinEmail = codeudores
    .slice(0, casillasCodeudor.length)
    .filter((f) => !f.email?.trim());
  if (codeudoresSinEmail.length > 0) {
    return {
      ok: false,
      message: "Los codeudores asignados a casillas deben tener correo electrónico."
    };
  }

  const resultado: KiaiPagareEmitirFirmante[] = [
    toKiaiFirmante(deudor, casillaDeudor.clave),
    ...casillasCodeudor.map((casilla, i) => toKiaiFirmante(codeudores[i]!, casilla.clave))
  ];

  return { ok: true, firmantes: resultado };
};

const calcularReferencia = (solicitudId: string, existentes: { referencia: string }[]): string => {
  const usadas = new Set(existentes.map((e) => e.referencia));
  if (!usadas.has(solicitudId)) return solicitudId;
  let n = 2;
  while (usadas.has(`${solicitudId}-${n}`)) n++;
  return `${solicitudId}-${n}`;
};

export const pagareSolicitudService = {
  async obtenerEstado(solicitudId: string, refreshVigente = false) {
    const solicitud = await prisma.solicitudes_credito.findUnique({
      where: { numero_solicitud: solicitudId },
      include: {
        firmantes_solicitud: { orderBy: { orden: "asc" } },
        pagares_emitidos: { orderBy: { id: "desc" } }
      }
    });

    if (!solicitud) {
      throw createError({ statusCode: 404, statusMessage: "Solicitud no encontrada" });
    }

    let pagares = solicitud.pagares_emitidos;
    let refreshWarning: string | null = null;

    if (refreshVigente) {
      const vigente = pagares.find((p) => KIAI_PAGARE_ESTADOS_VIGENTES.includes(p.estado));
      if (vigente) {
        try {
          const detalle = await apiKiaiPagares().obtenerPagare(vigente.kiai_pagare_id);
          await sincronizarPagareEmitido(vigente.id, detalle, vigente.estado);
          const updated = await prisma.pagares_emitidos.findUnique({ where: { id: vigente.id } });
          if (updated) {
            pagares = pagares.map((p) => (p.id === updated.id ? updated : p));
          }
        } catch (e: unknown) {
          const err = e as { message?: string };
          Log.warn("pagareSolicitud.obtenerEstado: no se pudo refrescar desde KIAI", {
            solicitudId,
            kiaiPagareId: vigente.kiai_pagare_id,
            error: err?.message
          });
          refreshWarning = err?.message || "No se pudo sincronizar el estado desde KIAI";
        }
      }
    }

    const mappedPagares = pagares.map(mapPagareLocal);
    const vigente = mappedPagares.find((p) => KIAI_PAGARE_ESTADOS_VIGENTES.includes(p.estado)) ?? null;

    return {
      solicitud: {
        numero_solicitud: solicitud.numero_solicitud,
        estado: solicitud.estado,
        valor_solicitud: String(solicitud.valor_solicitud),
        detalle_modalidad: solicitud.detalle_modalidad
      },
      firmantes: solicitud.firmantes_solicitud.map((f) => ({
        id: String(f.id),
        orden: f.orden,
        tipo: f.tipo,
        nombre_completo: f.nombre_completo,
        numero_documento: f.numero_documento,
        email: f.email,
        rol: f.rol,
        telefono: f.telefono
      })),
      pagares: mappedPagares,
      vigente,
      refreshWarning
    };
  },

  async emitir(params: {
    solicitudId: string;
    formatoId: string;
    nombre?: string;
    emitidoPor?: string | null;
  }) {
    const solicitud = await prisma.solicitudes_credito.findUnique({
      where: { numero_solicitud: params.solicitudId },
      include: {
        firmantes_solicitud: { orderBy: { orden: "asc" } },
        pagares_emitidos: { orderBy: { id: "desc" } }
      }
    });

    if (!solicitud) {
      throw createError({ statusCode: 404, statusMessage: "Solicitud no encontrada" });
    }

    const vigente = solicitud.pagares_emitidos.find((p) =>
      KIAI_PAGARE_ESTADOS_VIGENTES.includes(p.estado)
    );
    if (vigente) {
      throw createError({
        statusCode: 409,
        statusMessage: `La solicitud ya tiene un pagaré vigente (${vigente.estado}, ref. ${vigente.referencia}).`
      });
    }

    const formato = await apiKiaiPagares().obtenerFormato(params.formatoId);
    const mapeo = mapearFirmantesACasillas(solicitud.firmantes_solicitud, formato.casillas || []);
    if (!mapeo.ok) {
      throw createError({ statusCode: 400, statusMessage: mapeo.message });
    }

    const referencia = calcularReferencia(params.solicitudId, solicitud.pagares_emitidos);
    const nombrePagare = params.nombre?.trim() || `Pagaré solicitud ${params.solicitudId}`;

    const { pagare, idempotente } = await apiKiaiPagares().emitirPagare({
      formatoId: formato.id,
      referencia,
      nombre: nombrePagare,
      enviarPorCorreo: true,
      firmantes: mapeo.firmantes
    });

    const now = new Date();
    const saved = await prisma.pagares_emitidos.upsert({
      where: { kiai_pagare_id: pagare.id },
      create: {
        solicitud_id: params.solicitudId,
        kiai_pagare_id: pagare.id,
        referencia: pagare.referencia || referencia,
        formato_id: pagare.formatoId || formato.id,
        formato_nombre: pagare.formatoNombre || formato.nombre,
        estado: pagare.estado || "EN_FIRMA",
        numero: pagare.numero ?? null,
        nombre: pagare.nombre || nombrePagare,
        metodo_firma: pagare.metodoFirma || formato.metodoFirma || null,
        respuesta: pagare as unknown as object,
        emitido_por: params.emitidoPor || null,
        created_at: now,
        updated_at: now
      },
      update: {
        estado: pagare.estado || "EN_FIRMA",
        numero: pagare.numero ?? null,
        nombre: pagare.nombre || nombrePagare,
        metodo_firma: pagare.metodoFirma || formato.metodoFirma || null,
        respuesta: pagare as unknown as object,
        updated_at: now
      }
    });

    return {
      pagare: mapPagareLocal(saved),
      idempotente
    };
  }
};
