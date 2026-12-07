import { useApi } from "~/composables/useApi";
import type { PagareEmitidoLocal } from "~~/shared/types/kiai-pagares";

export interface PagareSolicitudFirmante {
  id: string;
  orden: number;
  tipo: string;
  nombre_completo: string;
  numero_documento: string;
  email: string;
  rol: string;
  telefono: string | null;
}

export interface PagareSolicitudEstado {
  solicitud: {
    numero_solicitud: string;
    estado: string;
    valor_solicitud: string;
    detalle_modalidad: string | null;
  };
  firmantes: PagareSolicitudFirmante[];
  pagares: PagareEmitidoLocal[];
  vigente: PagareEmitidoLocal | null;
  refreshWarning: string | null;
}

export const usePagareSolicitud = () => {
  const api = useApi();

  const obtenerEstado = async (
    solicitudId: string,
    refresh = false
  ): Promise<PagareSolicitudEstado> => {
    const qs = refresh ? "?refresh=1" : "";
    const res = await api.getJson<{
      success: boolean;
      data?: PagareSolicitudEstado;
      message?: string;
    }>(`/api/admin/solicitudes/${encodeURIComponent(solicitudId)}/pagare${qs}`, { auth: true });

    if (!res.success || !res.data) {
      throw new Error(res.message || "No se pudo consultar el estado de pagarés de la solicitud");
    }
    return res.data;
  };

  const emitirPagare = async (
    solicitudId: string,
    payload: { formatoId: string; nombre?: string }
  ): Promise<{ pagare: PagareEmitidoLocal; message: string }> => {
    const res = await api.postJson<{
      success: boolean;
      data?: PagareEmitidoLocal;
      message?: string;
    }>(`/api/admin/solicitudes/${encodeURIComponent(solicitudId)}/pagare`, payload, { auth: true });

    if (!res.success || !res.data) {
      throw new Error(res.message || "No se pudo emitir el pagaré");
    }
    return {
      pagare: res.data,
      message: res.message || "Pagaré emitido exitosamente."
    };
  };

  return {
    obtenerEstado,
    emitirPagare
  };
};
