import { reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { useApi } from "~/composables/useApi";
import type {
  ApiProveedorAmbiente,
  ApiProveedorTipoAuth
} from "~~/shared/types/api-proveedores";

export type ProveedorFormState = {
  codigo: string
  nombre: string
  host: string
  tipo_auth: ApiProveedorTipoAuth
  usuario: string
  password: string
  endpoint_token: string
  ambiente: ApiProveedorAmbiente
  activo: boolean
};

export function useApiProveedorForm() {
  const api = useApi();
  const router = useRouter();
  const loading = ref(false);
  const saving = ref(false);
  const errors = ref<Record<string, string>>({});
  const hasPassword = ref(false);

  const form = reactive<ProveedorFormState>({
    codigo: "",
    nombre: "",
    host: "",
    tipo_auth: "BASIC",
    usuario: "",
    password: "",
    endpoint_token: "",
    ambiente: "development",
    activo: true
  });

  const validate = (): boolean => {
    errors.value = {};
    if (!form.codigo.trim()) errors.value.codigo = "El código es requerido";
    if (!form.nombre.trim()) errors.value.nombre = "El nombre es requerido";
    if (!form.host.trim()) errors.value.host = "El host es requerido";
    return Object.keys(errors.value).length === 0;
  };

  const loadProveedor = async (id: number): Promise<boolean> => {
    loading.value = true;
    errors.value = {};
    try {
      const res = await api.getJson<{
        success: boolean
        data?: {
          codigo: string
          nombre: string
          host: string
          tipo_auth: ApiProveedorTipoAuth
          usuario: string | null
          has_password: boolean
          endpoint_token: string | null
          ambiente: ApiProveedorAmbiente
          activo: boolean
        }
        message?: string
      }>(`/api/admin/api-proveedores/${id}`, { auth: true });

      if (!res.success || !res.data) {
        errors.value.general = res.message || "No se pudo cargar el proveedor";
        return false;
      }

      form.codigo = res.data.codigo;
      form.nombre = res.data.nombre;
      form.host = res.data.host;
      form.tipo_auth = res.data.tipo_auth;
      form.usuario = res.data.usuario || "";
      form.password = "";
      form.endpoint_token = res.data.endpoint_token || "";
      form.ambiente = res.data.ambiente;
      form.activo = res.data.activo;
      hasPassword.value = res.data.has_password;
      return true;
    } catch (e: unknown) {
      const err = e as { data?: { error?: string }, message?: string };
      errors.value.general = err?.data?.error || err?.message || "Error al cargar";
      return false;
    } finally {
      loading.value = false;
    }
  };

  const createProveedor = async (): Promise<boolean> => {
    if (!validate()) return false;
    saving.value = true;
    errors.value = {};
    try {
      const res = await api.postJson<{
        success: boolean
        data?: { id: number }
        message?: string
        error?: string
      }>("/api/admin/api-proveedores", {
        codigo: form.codigo.trim(),
        nombre: form.nombre.trim(),
        host: form.host.trim(),
        tipo_auth: form.tipo_auth,
        usuario: form.usuario.trim() || null,
        password: form.password || null,
        endpoint_token: form.endpoint_token.trim() || null,
        ambiente: form.ambiente,
        activo: form.activo
      }, { auth: true });

      if (!res.success || !res.data?.id) {
        errors.value.general = res.message || res.error || "No se pudo crear";
        return false;
      }

      await router.push(`/admin/api-proveedores/${res.data.id}`);
      return true;
    } catch (e: unknown) {
      const err = e as { data?: { error?: string }, message?: string };
      errors.value.general = err?.data?.error || err?.message || "Error al crear";
      return false;
    } finally {
      saving.value = false;
    }
  };

  const updateProveedor = async (id: number): Promise<boolean> => {
    if (!validate()) return false;
    saving.value = true;
    errors.value = {};
    try {
      const payload: Record<string, unknown> = {
        codigo: form.codigo.trim(),
        nombre: form.nombre.trim(),
        host: form.host.trim(),
        tipo_auth: form.tipo_auth,
        usuario: form.usuario.trim() || null,
        endpoint_token: form.endpoint_token.trim() || null,
        ambiente: form.ambiente,
        activo: form.activo
      };
      if (form.password.trim()) {
        payload.password = form.password;
      }

      const res = await api.putJson<{
        success: boolean
        message?: string
        error?: string
      }>(`/api/admin/api-proveedores/${id}`, payload, { auth: true });

      if (!res.success) {
        errors.value.general = res.message || res.error || "No se pudo actualizar";
        return false;
      }

      await router.push(`/admin/api-proveedores/${id}`);
      return true;
    } catch (e: unknown) {
      const err = e as { data?: { error?: string }, message?: string };
      errors.value.general = err?.data?.error || err?.message || "Error al actualizar";
      return false;
    } finally {
      saving.value = false;
    }
  };

  const goBack = () => {
    void router.push("/admin/api-proveedores");
  };

  return {
    form,
    loading,
    saving,
    errors,
    hasPassword,
    loadProveedor,
    createProveedor,
    updateProveedor,
    goBack
  };
}
