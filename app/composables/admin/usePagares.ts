import { useApi } from "~/composables/useApi";
import { useSession } from "~/composables/useSession";
import type {
  KiaiPagareDetalle,
  KiaiPagaresListarParams,
  KiaiPagaresListarResult
} from "~~/shared/types/kiai-pagares";

export const usePagares = () => {
  const api = useApi();
  const { authHeader } = useSession();

  const listarPagares = async (
    params: KiaiPagaresListarParams = {}
  ): Promise<KiaiPagaresListarResult> => {
    const query = new URLSearchParams();
    if (params.top != null) query.set("$top", String(params.top));
    if (params.skip != null) query.set("$skip", String(params.skip));
    if (params.estado?.trim()) query.set("estado", params.estado.trim());
    if (params.buscar?.trim()) query.set("buscar", params.buscar.trim());

    const qs = query.toString();
    const res = await api.getJson<{
      success: boolean;
      data?: KiaiPagaresListarResult;
      message?: string;
    }>(`/api/admin/pagares${qs ? `?${qs}` : ""}`, { auth: true });

    if (!res.success || !res.data) {
      throw new Error(res.message || "No se pudo listar los pagarés");
    }
    return {
      value: Array.isArray(res.data.value) ? res.data.value : [],
      count: typeof res.data.count === "number" ? res.data.count : 0
    };
  };

  const obtenerPagare = async (pagareId: string): Promise<KiaiPagareDetalle> => {
    const res = await api.getJson<{
      success: boolean;
      data?: KiaiPagareDetalle;
      message?: string;
    }>(`/api/admin/pagares/${encodeURIComponent(pagareId)}`, { auth: true });

    if (!res.success || !res.data) {
      throw new Error(res.message || "No se pudo obtener el detalle del pagaré");
    }
    return res.data;
  };

  const descargarPdf = async (pagareId: string, filename?: string): Promise<void> => {
    const response = await $fetch.raw(
      api.urlFor(`/api/admin/pagares/${encodeURIComponent(pagareId)}/pdf`),
      {
        method: "GET",
        headers: authHeader.value as unknown as Record<string, string>,
        responseType: "blob"
      }
    );

    const blob = response._data as Blob;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || `pagare-${pagareId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return {
    listarPagares,
    obtenerPagare,
    descargarPdf
  };
};
