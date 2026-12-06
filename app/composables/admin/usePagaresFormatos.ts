import { useApi } from "~/composables/useApi";
import type {
  KiaiPagareFormatoDetalle,
  KiaiPagareFormatoResumen
} from "~~/shared/types/kiai-pagares";

export const usePagaresFormatos = () => {
  const api = useApi();

  const listarFormatos = async (forceRefresh = false): Promise<KiaiPagareFormatoResumen[]> => {
    const query = forceRefresh ? "?refresh=1" : "";
    const res = await api.getJson<{
      success: boolean;
      data?: KiaiPagareFormatoResumen[];
      message?: string;
    }>(`/api/admin/pagares/formatos${query}`, { auth: true });

    if (!res.success || !Array.isArray(res.data)) {
      throw new Error(res.message || "No se pudo obtener la lista de formatos de pagaré");
    }
    return res.data;
  };

  const obtenerFormato = async (
    formatoId: string,
    forceRefresh = false
  ): Promise<KiaiPagareFormatoDetalle> => {
    const query = forceRefresh ? "?refresh=1" : "";
    const res = await api.getJson<{
      success: boolean;
      data?: KiaiPagareFormatoDetalle;
      message?: string;
    }>(`/api/admin/pagares/formatos/${encodeURIComponent(formatoId)}${query}`, { auth: true });

    if (!res.success || !res.data) {
      throw new Error(res.message || "No se pudo obtener el detalle del formato de pagaré");
    }
    return res.data;
  };

  return {
    listarFormatos,
    obtenerFormato
  };
};
