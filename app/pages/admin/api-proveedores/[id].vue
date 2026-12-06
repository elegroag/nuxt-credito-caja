<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import type { TableColumn } from "@nuxt/ui";
import { useApi } from "~/composables/useApi";
import { API_ENDPOINT_METODOS } from "~~/shared/types/api-proveedores";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

type EndpointRow = {
  id: number;
  codigo: string;
  nombre: string;
  url: string;
  metodo: string;
  activo: boolean;
  client_id: string | null;
  params: unknown | null;
  body_estructura: unknown | null;
};

type ProveedorDetail = {
  id: number;
  codigo: string;
  nombre: string;
  host: string;
  tipo_auth: string;
  usuario: string | null;
  has_password: boolean;
  endpoint_token: string | null;
  ambiente: string;
  activo: boolean;
  endpoints: EndpointRow[];
};

const route = useRoute();
const api = useApi();
const toast = useToast();
const loading = ref(true);
const error = ref("");
const proveedor = ref<ProveedorDetail | null>(null);
const savingEndpoint = ref(false);
const deletingEndpoint = ref(false);

const modalOpen = ref(false);
const deleteOpen = ref(false);
const editingEndpoint = ref<EndpointRow | null>(null);
const deletingTarget = ref<EndpointRow | null>(null);
const modalErrors = ref<Record<string, string>>({});

const endpointForm = reactive({
  codigo: "",
  nombre: "",
  url: "",
  metodo: "POST" as string,
  client_id: "",
  paramsText: "",
  bodyText: "",
  activo: true
});

const opcionesMetodo = API_ENDPOINT_METODOS.map((v) => ({ label: v, value: v }));
const opcionesActivo = [
  { label: "Activo", value: true },
  { label: "Inactivo", value: false }
];

const filtroBusqueda = ref("");
const filtroMetodo = ref<string>("all");
const filtroEstado = ref<"all" | "activo" | "inactivo">("all");
const paginacion = ref({ page: 1, limit: 10 });

const opcionesFiltroMetodo = [
  { label: "Todos los métodos", value: "all" },
  ...opcionesMetodo
];
const opcionesFiltroEstado = [
  { label: "Todos los estados", value: "all" },
  { label: "Activo", value: "activo" },
  { label: "Inactivo", value: "inactivo" }
];
const opcionesLimite = [
  { label: "10 / pág.", value: 10 },
  { label: "20 / pág.", value: 20 },
  { label: "50 / pág.", value: 50 }
];

const columns: TableColumn<EndpointRow>[] = [
  { accessorKey: "codigo", header: "Código" },
  { accessorKey: "nombre", header: "Nombre" },
  { accessorKey: "metodo", header: "Método" },
  { accessorKey: "url", header: "URL" },
  { id: "activo", header: "Estado" },
  { id: "acciones", header: "" }
];

const titulo = computed(() => proveedor.value?.nombre || "Detalle proveedor");
const modalTitle = computed(() => (editingEndpoint.value ? "Editar endpoint" : "Nuevo endpoint"));
const proveedorId = computed(() => Number(route.params.id));

const endpointsFiltrados = computed(() => {
  const rows = proveedor.value?.endpoints ?? [];
  const q = filtroBusqueda.value.trim().toLowerCase();

  return rows.filter((ep) => {
    if (filtroMetodo.value !== "all" && ep.metodo !== filtroMetodo.value) return false;
    if (filtroEstado.value === "activo" && !ep.activo) return false;
    if (filtroEstado.value === "inactivo" && ep.activo) return false;
    if (!q) return true;
    return (
      ep.codigo.toLowerCase().includes(q)
      || ep.nombre.toLowerCase().includes(q)
      || ep.url.toLowerCase().includes(q)
    );
  });
});

const totalFiltrado = computed(() => endpointsFiltrados.value.length);

const offsetEndpoints = computed(
  () => (paginacion.value.page - 1) * paginacion.value.limit
);

const endpointsPagina = computed(() => {
  const start = offsetEndpoints.value;
  return endpointsFiltrados.value.slice(start, start + paginacion.value.limit);
});

const resumenEndpoints = computed(() => {
  const total = proveedor.value?.endpoints.length ?? 0;
  const filtrado = totalFiltrado.value;
  if (total === 0) return "0 endpoints";
  if (filtrado === total) {
    return `${total} endpoint${total === 1 ? "" : "s"}`;
  }
  return `${filtrado} de ${total} endpoints`;
});

const rangoEndpoints = computed(() => {
  const total = totalFiltrado.value;
  if (total === 0) return "Mostrando 0 de 0";
  const from = offsetEndpoints.value + 1;
  const to = Math.min(offsetEndpoints.value + endpointsPagina.value.length, total);
  return `Mostrando ${from}–${to} de ${total}`;
});

const hayFiltrosActivos = computed(
  () =>
    filtroBusqueda.value.trim() !== ""
    || filtroMetodo.value !== "all"
    || filtroEstado.value !== "all"
);

const resetPaginaEndpoints = () => {
  paginacion.value.page = 1;
};

const limpiarFiltrosEndpoints = () => {
  filtroBusqueda.value = "";
  filtroMetodo.value = "all";
  filtroEstado.value = "all";
  resetPaginaEndpoints();
};

const irAPaginaEndpoints = (page: number) => {
  paginacion.value.page = page;
};

watch([filtroBusqueda, filtroMetodo, filtroEstado], () => {
  resetPaginaEndpoints();
});

watch(
  () => paginacion.value.limit,
  () => {
    resetPaginaEndpoints();
  }
);

watch(totalFiltrado, (total) => {
  const maxPage = Math.max(1, Math.ceil(total / paginacion.value.limit) || 1);
  if (paginacion.value.page > maxPage) {
    paginacion.value.page = maxPage;
  }
});

const parseJsonField = (
  text: string,
  field: string
): { ok: true; value: unknown | null } | { ok: false } => {
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch {
    modalErrors.value[field] = "JSON inválido";
    return { ok: false };
  }
};

const load = async () => {
  loading.value = true;
  error.value = "";
  proveedor.value = null;

  if (!Number.isFinite(proveedorId.value) || proveedorId.value <= 0) {
    error.value = "ID de proveedor inválido";
    loading.value = false;
    return;
  }

  try {
    const res = await api.getJson<{
      success: boolean;
      data?: ProveedorDetail;
      message?: string;
    }>(`/api/admin/api-proveedores/${proveedorId.value}`, { auth: true });

    if (!res.success || !res.data) {
      error.value = res.message || "No se pudo cargar el proveedor";
      return;
    }
    proveedor.value = res.data;
  } catch (e: unknown) {
    const err = e as { data?: { error?: string }; message?: string };
    error.value = err?.data?.error || err?.message || "Error al cargar proveedor";
  } finally {
    loading.value = false;
  }
};

const resetEndpointForm = () => {
  endpointForm.codigo = "";
  endpointForm.nombre = "";
  endpointForm.url = "";
  endpointForm.metodo = "POST";
  endpointForm.client_id = "";
  endpointForm.paramsText = "";
  endpointForm.bodyText = "";
  endpointForm.activo = true;
  modalErrors.value = {};
  editingEndpoint.value = null;
};

const openCreateEndpoint = () => {
  resetEndpointForm();
  modalOpen.value = true;
};

const openEditEndpoint = (row: EndpointRow) => {
  editingEndpoint.value = row;
  endpointForm.codigo = row.codigo;
  endpointForm.nombre = row.nombre;
  endpointForm.url = row.url;
  endpointForm.metodo = row.metodo;
  endpointForm.client_id = row.client_id || "";
  endpointForm.paramsText = row.params ? JSON.stringify(row.params, null, 2) : "";
  endpointForm.bodyText = row.body_estructura ? JSON.stringify(row.body_estructura, null, 2) : "";
  endpointForm.activo = row.activo;
  modalErrors.value = {};
  modalOpen.value = true;
};

const openDeleteEndpoint = (row: EndpointRow) => {
  deletingTarget.value = row;
  deleteOpen.value = true;
};

const saveEndpoint = async () => {
  modalErrors.value = {};
  if (!endpointForm.codigo.trim()) modalErrors.value.codigo = "Requerido";
  if (!endpointForm.nombre.trim()) modalErrors.value.nombre = "Requerido";
  if (!endpointForm.url.trim()) modalErrors.value.url = "Requerido";

  const paramsParsed = parseJsonField(endpointForm.paramsText, "paramsText");
  const bodyParsed = parseJsonField(endpointForm.bodyText, "bodyText");
  if (!paramsParsed.ok || !bodyParsed.ok) return;
  if (Object.keys(modalErrors.value).length > 0) return;

  savingEndpoint.value = true;
  try {
    const payload = {
      codigo: endpointForm.codigo.trim(),
      nombre: endpointForm.nombre.trim(),
      url: endpointForm.url.trim(),
      metodo: endpointForm.metodo,
      client_id: endpointForm.client_id.trim() || null,
      params: paramsParsed.value,
      body_estructura: bodyParsed.value,
      activo: endpointForm.activo
    };

    if (editingEndpoint.value) {
      await api.putJson(
        `/api/admin/api-proveedores/${proveedorId.value}/endpoints/${editingEndpoint.value.id}`,
        payload,
        { auth: true }
      );
      toast.add({ title: "Endpoint actualizado", color: "success" });
    } else {
      await api.postJson(`/api/admin/api-proveedores/${proveedorId.value}/endpoints`, payload, {
        auth: true
      });
      toast.add({ title: "Endpoint creado", color: "success" });
    }

    modalOpen.value = false;
    await load();
  } catch (e: unknown) {
    const err = e as { data?: { error?: string }; message?: string };
    modalErrors.value.general =
      err?.data?.error || err?.message || "No se pudo guardar el endpoint";
  } finally {
    savingEndpoint.value = false;
  }
};

const confirmDeleteEndpoint = async () => {
  if (!deletingTarget.value) return;
  deletingEndpoint.value = true;
  try {
    await api.deleteJson(
      `/api/admin/api-proveedores/${proveedorId.value}/endpoints/${deletingTarget.value.id}`,
      null,
      { auth: true }
    );
    toast.add({ title: "Endpoint eliminado", color: "success" });
    deleteOpen.value = false;
    deletingTarget.value = null;
    await load();
  } catch (e: unknown) {
    const err = e as { data?: { error?: string }; message?: string };
    toast.add({
      title: err?.data?.error || err?.message || "Error al eliminar",
      color: "error"
    });
  } finally {
    deletingEndpoint.value = false;
  }
};

onMounted(() => {
  void load();
});
</script>

<template>
  <div class="mx-auto max-w-7xl px-4 py-6 sm:py-8 space-y-6">
    <div class="flex flex-wrap items-center gap-3">
      <UButton
        variant="ghost"
        color="neutral"
        icon="i-lucide-arrow-left"
        to="/admin/api-proveedores"
      />
      <div class="min-w-0 flex-1">
        <h1 class="text-xl font-semibold text-foreground truncate">
          {{ titulo }}
        </h1>
        <p class="text-sm text-muted-foreground">Detalle del proveedor y gestión de endpoints</p>
      </div>
      <UButton
        v-if="proveedor"
        color="primary"
        variant="soft"
        icon="i-lucide-pencil"
        :to="`/admin/api-proveedores/edit/${proveedor.id}`"
      >
        Editar proveedor
      </UButton>
    </div>

    <div
      v-if="loading"
      class="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground"
    >
      <UIcon name="i-lucide-loader-circle" class="w-8 h-8 animate-spin text-primary" />
      <p class="text-sm">Cargando detalle…</p>
    </div>

    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="error"
    />

    <template v-else-if="proveedor">
      <UPageCard
        title="Información del proveedor"
        :description="proveedor.codigo"
        :ui="{ container: 'sm:p-6' }"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p class="text-muted-foreground">Host</p>
            <p class="font-medium break-all">
              {{ proveedor.host }}
            </p>
          </div>
          <div>
            <p class="text-muted-foreground">Ambiente</p>
            <p class="font-medium">
              {{ proveedor.ambiente }}
            </p>
          </div>
          <div>
            <p class="text-muted-foreground">Tipo auth</p>
            <p class="font-medium">
              {{ proveedor.tipo_auth }}
            </p>
          </div>
          <div>
            <p class="text-muted-foreground">Estado</p>
            <UBadge :color="proveedor.activo ? 'success' : 'neutral'" variant="subtle">
              {{ proveedor.activo ? "Activo" : "Inactivo" }}
            </UBadge>
          </div>
          <div>
            <p class="text-muted-foreground">Usuario</p>
            <p class="font-medium">
              {{ proveedor.usuario || "—" }}
            </p>
          </div>
          <div>
            <p class="text-muted-foreground">Password</p>
            <p class="font-medium">
              {{ proveedor.has_password ? "Configurado" : "No definido" }}
            </p>
          </div>
          <div class="sm:col-span-2">
            <p class="text-muted-foreground">Endpoint token</p>
            <p class="font-medium break-all">
              {{ proveedor.endpoint_token || "—" }}
            </p>
          </div>
        </div>
      </UPageCard>

      <UPageCard :ui="{ container: 'p-0 sm:p-0' }">
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-3 w-full px-4 sm:px-6 py-4">
            <div>
              <h2 class="text-base font-semibold">Endpoints</h2>
              <p class="text-sm text-muted-foreground">
                {{ resumenEndpoints }}
              </p>
            </div>
            <UButton color="primary" icon="i-lucide-plus" @click="openCreateEndpoint">
              Nuevo endpoint
            </UButton>
          </div>
        </template>

        <div
          v-if="proveedor.endpoints.length === 0"
          class="py-10 text-center text-sm text-muted-foreground"
        >
          Este proveedor no tiene endpoints. Crea el primero.
        </div>
        <template v-else>
          <div
            class="flex flex-col gap-3 border-b border-default px-4 sm:px-6 py-3 sm:flex-row sm:flex-wrap sm:items-end"
          >
            <UFormField
              label="Buscar"
              class="w-full sm:flex-1 sm:min-w-[14rem]"
            >
              <UInput
                v-model="filtroBusqueda"
                icon="i-lucide-search"
                placeholder="Código, nombre o URL…"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Método"
              class="w-full sm:w-44"
            >
              <USelect
                v-model="filtroMetodo"
                :items="opcionesFiltroMetodo"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Estado"
              class="w-full sm:w-44"
            >
              <USelect
                v-model="filtroEstado"
                :items="opcionesFiltroEstado"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Por página"
              class="w-full sm:w-36"
            >
              <USelect
                v-model.number="paginacion.limit"
                :items="opcionesLimite"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
            <UButton
              v-if="hayFiltrosActivos"
              color="neutral"
              variant="ghost"
              icon="i-lucide-x"
              label="Limpiar"
              class="sm:mb-0.5"
              @click="limpiarFiltrosEndpoints"
            />
          </div>

          <div
            v-if="totalFiltrado === 0"
            class="py-10 text-center text-sm text-muted-foreground"
          >
            Ningún endpoint coincide con los filtros.
            <button
              type="button"
              class="ml-1 text-primary hover:underline"
              @click="limpiarFiltrosEndpoints"
            >
              Limpiar filtros
            </button>
          </div>
          <template v-else>
            <UTable
              :data="endpointsPagina"
              :columns="columns"
              class="w-full"
            >
              <template #metodo-cell="{ row }">
                <UBadge color="primary" variant="subtle">
                  {{ row.original.metodo }}
                </UBadge>
              </template>
              <template #url-cell="{ row }">
                <span class="font-mono text-xs break-all">{{ row.original.url }}</span>
              </template>
              <template #activo-cell="{ row }">
                <UBadge :color="row.original.activo ? 'success' : 'neutral'" variant="subtle">
                  {{ row.original.activo ? "Activo" : "Inactivo" }}
                </UBadge>
              </template>
              <template #acciones-cell="{ row }">
                <div class="flex justify-end gap-2">
                  <UButton
                    size="sm"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-pencil"
                    @click="openEditEndpoint(row.original)"
                  />
                  <UButton
                    size="sm"
                    color="error"
                    variant="ghost"
                    icon="i-lucide-trash-2"
                    @click="openDeleteEndpoint(row.original)"
                  />
                </div>
              </template>
            </UTable>
            <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-default">
              <p class="text-xs text-muted-foreground">
                {{ rangoEndpoints }}
              </p>
              <UPagination
                :page="paginacion.page"
                :items-per-page="paginacion.limit"
                :total="totalFiltrado"
                @update:page="irAPaginaEndpoints"
              />
            </div>
          </template>
        </template>
      </UPageCard>
    </template>

    <UModal
      v-model:open="modalOpen"
      :title="modalTitle"
      description="Define la ruta relativa al host del proveedor."
      :ui="{ footer: 'justify-end' }"
      class="max-w-2xl"
    >
      <template #body>
        <div class="space-y-4">
          <UAlert
            v-if="modalErrors.general"
            color="error"
            variant="subtle"
            :title="modalErrors.general"
          />
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <UFormField label="Código" required :error="modalErrors.codigo">
              <UInput v-model="endpointForm.codigo" class="w-full" />
            </UFormField>
            <UFormField label="Método">
              <USelect
                v-model="endpointForm.metodo"
                :items="opcionesMetodo"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Nombre" required :error="modalErrors.nombre" class="sm:col-span-2">
              <UInput v-model="endpointForm.nombre" class="w-full" />
            </UFormField>
            <UFormField label="URL" required :error="modalErrors.url" class="sm:col-span-2">
              <UInput v-model="endpointForm.url" placeholder="/api/recurso" class="w-full" />
            </UFormField>
            <UFormField label="Client ID">
              <UInput v-model="endpointForm.client_id" class="w-full" />
            </UFormField>
            <UFormField label="Estado">
              <USelect
                v-model="endpointForm.activo"
                :items="opcionesActivo"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Params (JSON)" :error="modalErrors.paramsText" class="sm:col-span-2">
              <UTextarea
                v-model="endpointForm.paramsText"
                :rows="4"
                placeholder="{ }"
                class="w-full font-mono text-xs"
              />
            </UFormField>
            <UFormField
              label="Body estructura (JSON)"
              :error="modalErrors.bodyText"
              class="sm:col-span-2"
            >
              <UTextarea
                v-model="endpointForm.bodyText"
                :rows="4"
                placeholder="{ }"
                class="w-full font-mono text-xs"
              />
            </UFormField>
          </div>
        </div>
      </template>
      <template #footer="{ close }">
        <UButton color="neutral" variant="outline" :disabled="savingEndpoint" @click="close()">
          Cancelar
        </UButton>
        <UButton
          color="primary"
          icon="i-lucide-save"
          :loading="savingEndpoint"
          @click="saveEndpoint"
        >
          Guardar
        </UButton>
      </template>
    </UModal>

    <UModal
      v-model:open="deleteOpen"
      title="Eliminar endpoint"
      description="Esta acción no se puede deshacer."
      :ui="{ footer: 'justify-end' }"
    >
      <template #body>
        <p class="text-sm text-muted-foreground">
          ¿Eliminar
          <strong>{{ deletingTarget?.codigo }}</strong>?
        </p>
      </template>
      <template #footer="{ close }">
        <UButton color="neutral" variant="outline" :disabled="deletingEndpoint" @click="close()">
          Cancelar
        </UButton>
        <UButton
          color="error"
          icon="i-lucide-trash-2"
          :loading="deletingEndpoint"
          @click="confirmDeleteEndpoint"
        >
          Eliminar
        </UButton>
      </template>
    </UModal>
  </div>
</template>
