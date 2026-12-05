<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import type { TableColumn } from "@nuxt/ui";
import { useApi } from "~/composables/useApi";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

type ProveedorRow = {
  id: number;
  codigo: string;
  nombre: string;
  host: string;
  tipo_auth: string;
  ambiente: string;
  activo: boolean;
  endpoints_count: number;
  updated_at: string | null;
};

const api = useApi();
const router = useRouter();
const loading = ref(true);
const error = ref("");
const items = ref<ProveedorRow[]>([]);
const total = ref(0);
const busqueda = ref("");
const filtroActivo = ref<string | null>(null);
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

const opcionesActivo = [
  { label: "Todos", value: null },
  { label: "Activo", value: "true" },
  { label: "Inactivo", value: "false" }
];

const columns: TableColumn<ProveedorRow>[] = [
  { accessorKey: "codigo", header: "Código" },
  { accessorKey: "nombre", header: "Nombre" },
  { accessorKey: "host", header: "Host" },
  { accessorKey: "tipo_auth", header: "Auth" },
  { accessorKey: "ambiente", header: "Ambiente" },
  { accessorKey: "endpoints_count", header: "Endpoints" },
  { id: "activo", header: "Estado" },
  { id: "acciones", header: "" }
];

const load = async () => {
  loading.value = true;
  error.value = "";
  try {
    const params = new URLSearchParams();
    if (busqueda.value.trim()) params.set("busqueda", busqueda.value.trim());
    if (filtroActivo.value) params.set("activo", filtroActivo.value);

    const res = await api.getJson<{
      success: boolean;
      data?: { items: ProveedorRow[]; total: number };
      message?: string;
    }>(`/api/admin/api-proveedores?${params.toString()}`, { auth: true });

    if (!res.success || !res.data) {
      error.value = res.message || "No se pudieron cargar los proveedores";
      items.value = [];
      total.value = 0;
      return;
    }

    items.value = res.data.items;
    total.value = res.data.total;
  } catch (e: unknown) {
    const err = e as { data?: { error?: string }; message?: string };
    error.value = err?.data?.error || err?.message || "Error al cargar proveedores";
    items.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
};

const debounceSearch = () => {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    void load();
  }, 300);
};

const irADetalle = (id: number) => {
  void router.push(`/admin/api-proveedores/${id}`);
};

const resumen = computed(() => `${total.value} proveedor${total.value === 1 ? "" : "es"}`);

watch(filtroActivo, () => {
  void load();
});

onMounted(() => {
  void load();
});
</script>

<template>
  <div class="mx-auto max-w-7xl px-4 py-6 sm:py-8 space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold text-foreground flex items-center gap-2">
          <UIcon name="i-lucide-cable" class="w-5 h-5 text-primary" />
          Api Proveedores
        </h1>
        <p class="mt-1 text-sm text-muted-foreground">
          Catálogo de APIs externas. Entra al detalle para gestionar endpoints.
        </p>
      </div>
      <div class="flex items-center gap-3">
        <UBadge color="neutral" variant="subtle">
          {{ resumen }}
        </UBadge>
        <UButton color="primary" icon="i-lucide-plus" to="/admin/api-proveedores/create">
          Nuevo proveedor
        </UButton>
      </div>
    </div>

    <UPageCard :ui="{ container: 'sm:p-4' }">
      <div class="flex flex-col sm:flex-row gap-3">
        <UInput
          v-model="busqueda"
          icon="i-lucide-search"
          placeholder="Buscar por código, nombre o host…"
          class="w-full sm:max-w-sm"
          @update:model-value="debounceSearch"
        />
        <USelect
          v-model="filtroActivo"
          :items="opcionesActivo"
          value-key="value"
          label-key="label"
          class="w-full sm:w-40"
        />
      </div>
    </UPageCard>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="error"
    />

    <UPageCard :ui="{ container: 'p-0 sm:p-0' }">
      <div
        v-if="loading"
        class="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground"
      >
        <UIcon name="i-lucide-loader-circle" class="w-8 h-8 animate-spin text-primary" />
        <p class="text-sm">Cargando proveedores…</p>
      </div>

      <div v-else-if="items.length === 0" class="py-12 text-center text-sm text-muted-foreground">
        No hay proveedores para mostrar.
      </div>

      <UTable v-else :data="items" :columns="columns" class="w-full">
        <template #activo-cell="{ row }">
          <UBadge :color="row.original.activo ? 'success' : 'neutral'" variant="subtle">
            {{ row.original.activo ? "Activo" : "Inactivo" }}
          </UBadge>
        </template>
        <template #acciones-cell="{ row }">
          <div class="flex justify-end gap-2">
            <UButton
              size="sm"
              color="primary"
              variant="soft"
              icon="i-lucide-eye"
              @click="irADetalle(row.original.id)"
            >
              Ver
            </UButton>
            <UButton
              size="sm"
              color="neutral"
              variant="ghost"
              icon="i-lucide-pencil"
              :to="`/admin/api-proveedores/edit/${row.original.id}`"
            />
          </div>
        </template>
      </UTable>
    </UPageCard>
  </div>
</template>
