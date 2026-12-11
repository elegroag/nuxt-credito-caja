import type { EstadoSolicitud } from "~~/shared/types/enums";

/** Estados terminales desde los que no se permite avanzar por acciones admin. */
export const ESTADOS_CIERRE_SOLICITUD = [
  "RECHAZADA",
  "DESESTIMADA",
  "CANCELADA",
  "DESISTE",
  "DESEMBOLSADO"
] as const satisfies readonly EstadoSolicitud[];

type EstadoCierre = (typeof ESTADOS_CIERRE_SOLICITUD)[number];

/** Orígenes válidos para la primera aprobación (pre-firma). */
const ORIGENES_PRIMERA_APROBACION = [
  "POSTULADO",
  "DOCUMENTOS_CARGADOS",
  "ENVIADO_VALIDACION"
] as const satisfies readonly EstadoSolicitud[];

/**
 * Destino del botón «Aprobar» según el estado actual.
 * Firmado → evaluación final; evaluación final → desembolsado.
 */
export function estadoDestinoAprobacionAdmin(
  estadoActual: string
): EstadoSolicitud {
  if (estadoActual === "FIRMADO") {
    return "EVALUACION_FINAL";
  }
  if (estadoActual === "EVALUACION_FINAL") {
    return "DESEMBOLSADO";
  }
  return "APROBADA";
}

/** True si el estado seleccionado corresponde a la acción «Aprobar». */
export function esSeleccionAprobacionAdmin(
  estadoActual: string,
  estadoSeleccionado: string
): boolean {
  return estadoSeleccionado === estadoDestinoAprobacionAdmin(estadoActual);
}

function esEstadoCierre(estado: string): estado is EstadoCierre {
  return (ESTADOS_CIERRE_SOLICITUD as readonly string[]).includes(estado);
}

/**
 * Valida transiciones manuales del admin vía PUT /estado.
 * No cubre rutas propias de firma (iniciar/cancelar/sincronizar KIAI).
 */
export function puedeTransicionarEstadoAdmin(
  desde: string,
  hacia: string
): { ok: true } | { ok: false; message: string } {
  if (!desde || !hacia) {
    return { ok: false, message: "Estado origen y destino son requeridos" };
  }

  if (desde === hacia) {
    return {
      ok: false,
      message: "El nuevo estado debe ser distinto al estado actual"
    };
  }

  if (esEstadoCierre(desde)) {
    return {
      ok: false,
      message: `No se puede cambiar el estado desde ${desde} (estado de cierre)`
    };
  }

  // Cierres / rechazo / desistimiento desde cualquier estado activo
  // (DESEMBOLSADO solo como destino explícito desde evaluación final)
  if (
    esEstadoCierre(hacia)
    && hacia !== "DESEMBOLSADO"
  ) {
    return { ok: true };
  }

  // Primera aprobación (antes de firma)
  if (
    hacia === "APROBADA"
    && (ORIGENES_PRIMERA_APROBACION as readonly string[]).includes(desde)
  ) {
    return { ok: true };
  }

  // Post-firma: enviar a evaluación final (no volver a APROBADA)
  if (desde === "FIRMADO" && hacia === "EVALUACION_FINAL") {
    return { ok: true };
  }

  // Evaluación final → desembolso
  if (desde === "EVALUACION_FINAL" && hacia === "DESEMBOLSADO") {
    return { ok: true };
  }

  if (desde === "FIRMADO" && hacia === "APROBADA") {
    return {
      ok: false,
      message:
        "Una solicitud firmada no puede volver a APROBADA; debe pasar a evaluación final (EVALUACION_FINAL)"
    };
  }

  if (desde === "EVALUACION_FINAL" && hacia === "APROBADA") {
    return {
      ok: false,
      message:
        "Desde evaluación final el siguiente paso es DESEMBOLSADO, no APROBADA"
    };
  }

  return {
    ok: false,
    message: `Transición no permitida: ${desde} → ${hacia}`
  };
}
