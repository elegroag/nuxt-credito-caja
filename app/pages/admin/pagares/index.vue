<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import type { TableColumn } from "@nuxt/ui";
import { usePagares } from "~/composables/admin/usePagares";
import {
  KIAI_PAGARE_ESTADOS,
  KIAI_PAGARE_ESTADOS_CON_PDF,
  type KiaiPagareEstado,
  type KiaiPagareResumen
} from "~~/shared/types/kiai-pagares";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

useSeoMeta({
  title: "Pagarés | Comfaca Crédito"
});

const { isAdministrator, hasPermission } = usePermissions();
const { ready } = useSession();
await ready;
if (!isAdministrator.value && !hasPermission("pagares.view")) {
  await navigateTo("/dash");
}

const { listarPagares, descargarPdf } = usePagares();

const PAGE_SIZE = 20;
const loading = ref(true);
const refreshing = ref(false);
const downloadingId = ref<string | null>(null);
const error = ref("");
const items = ref<KiaiPagareResumen[]>([]);
const total = ref(0);
const page = ref(1);
const FILTRO_ESTADO_TODOS = "TODOS";
const filtroEstado = ref<string>(FILTRO_ESTADO_TODOS);
const filtroBuscar = ref("");
const buscarAplicado = ref("");

const estadoOptions = [
  { value: FILTRO_ESTADO_TODOS, label: "Todos los estados" },
  ...KIAI_PAGARE_ESTADOS
];

const columns: TableColumn<KiaiPagareResumen>[] = [
  { accessorKey: "numero", header: "Nº" },
  { accessorKey: "nombre", header: "Nombre" },
  { accessorKey: "referencia", header: "Referencia" },
  { accessorKey: "estado", header: "Estado" },
  { accessorKey: "formatoNombre", header: "Formato" },
  { accessorKey: "creadoEn", header: "Creado" },
  { id: "acciones", header: "" }
];

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)));

const formatearFecha = (fecha: string | null | undefined): string => {
  if (!fecha) return "—";
  return new Intl.DateTimeFormat("es-CO", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(fecha));
};

const colorEstado = (estado: string): "primary" | "success" | "warning" | "error" | "neutral" => {
  switch (estado) {
    case "EN_FIRMA":
      return "warning";
    case "FIRMADO_EN_BLANCO":
    case "LLENADO":
      return "success";
    case "PAGADO":
      return "primary";
    case "ANULADO":
    case "CANCELADO":
      return "error";
    default:
      return "neutral";
  }
};

const puedeDescargarPdf = (estado: string) => KIAI_PAGARE_ESTADOS_CON_PDF.includes(estado);

const cargar = async (force = false) => {
  if (force) refreshing.value = true;
  else loading.value = true;
  error.value = "";

  try {
    const result = await listarPagares({
      top: PAGE_SIZE,
      skip: (page.value - 1) * PAGE_SIZE,
      estado: filtroEstado.value !== FILTRO_ESTADO_TODOS
        ? (filtroEstado.value as KiaiPagareEstado)
        : undefined,
      buscar: buscarAplicado.value || undefined
    });
    items.value = result.value;
    total.value = result.count;
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    error.value = err?.data?.statusMessage
      || err?.data?.message
      || err?.message
      || "Error al listar pagarés en KIAI";
    items.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
};

const aplicarBusqueda = () => {
  buscarAplicado.value = filtroBuscar.value.trim();
  page.value = 1;
  void cargar(true);
};

const onDescargar = async (row: KiaiPagareResumen) => {
  downloadingId.value = row.id;
  try {
    await descargarPdf(row.id, `pagare-${row.numero || row.id}.pdf`);
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    error.value = err?.data?.statusMessage
      || err?.data?.message
      || err?.message
      || "No se pudo descargar el PDF del pagaré";
  } finally {
    downloadingId.value = null;
  }
};

watch([filtroEstado, page], () => {
  void cargar(true);
});

onMounted(() => {
  void cargar(false);
});
</script>

<template>
  <div class="mx-auto max-w-7xl px-4 py-6 sm:py-8 space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-foreground">
          Pagarés
        </h1>
        <p class="text-sm text-muted-foreground mt-1">
          Consulta de pagarés emitidos en KIAI (listado, detalle y PDF vigente).
        </p>
      </div>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-refresh-cw"
        :loading="refreshing"
        label="Actualizar"
        @click="cargar(true)"
      />
    </div>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="No se pudieron cargar los pagarés"
      :description="error"
    />

    <UPageCard :ui="{ container: 'p-0 sm:p-0' }">
      <template #header>
        <div class="flex flex-col lg:flex-row lg:items-end gap-3 w-full px-4 sm:px-6 py-4">
          <div class="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <UFormField label="Estado">
              <USelect
                v-model="filtroEstado"
                :items="estadoOptions"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Buscar">
              <div class="flex gap-2">
                <UInput
                  v-model="filtroBuscar"
                  icon="i-lucide-search"
                  placeholder="Referencia, nombre, firmante…"
                  class="w-full"
                  @keydown.enter.prevent="aplicarBusqueda"
                />
                <UButton
                  color="primary"
                  variant="soft"
                  label="Buscar"
                  @click="aplicarBusqueda"
                />
              </div>
            </UFormField>
          </div>
          <p class="text-sm text-muted-foreground shrink-0 pb-1">
            {{ total }} resultado{{ total === 1 ? "" : "s" }}
          </p>
        </div>
      </template>

      <div
        v-if="loading"
        class="flex flex-col items-center justify-center py-14 gap-3 text-muted-foreground"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="w-7 h-7 animate-spin text-primary"
        />
        <p class="text-sm">
          Consultando pagarés en KIAI…
        </p>
      </div>

      <div
        v-else-if="items.length === 0 && !error"
        class="py-12 text-center text-sm text-muted-foreground"
      >
        No hay pagarés con los filtros actuales.
      </div>

      <template v-else-if="items.length > 0">
        <UTable
          :data="items"
          :columns="columns"
          class="w-full"
        >
          <template #numero-cell="{ row }">
            <span class="font-mono text-sm">{{ row.original.numero }}</span>
          </template>
          <template #nombre-cell="{ row }">
            <span class="font-medium text-foreground">{{ row.original.nombre }}</span>
          </template>
          <template #referencia-cell="{ row }">
            <span class="font-mono text-xs text-muted-foreground">
              {{ row.original.referencia || "—" }}
            </span>
          </template>
          <template #estado-cell="{ row }">
            <UBadge
              :color="colorEstado(row.original.estado)"
              variant="subtle"
            >
              {{ row.original.estado }}
            </UBadge>
          </template>
          <template #formatoNombre-cell="{ row }">
            <span class="text-sm text-muted-foreground">{{ row.original.formatoNombre }}</span>
          </template>
          <template #creadoEn-cell="{ row }">
            <span class="text-sm text-muted-foreground">{{ formatearFecha(row.original.creadoEn) }}</span>
          </template>
          <template #acciones-cell="{ row }">
            <div class="flex justify-end gap-2">
              <UButton
                v-if="puedeDescargarPdf(row.original.estado)"
                size="sm"
                color="neutral"
                variant="outline"
                icon="i-lucide-download"
                :loading="downloadingId === row.original.id"
                @click="onDescargar(row.original)"
              />
              <UButton
                size="sm"
                color="primary"
                variant="soft"
                icon="i-lucide-eye"
                label="Ver"
                :to="`/admin/pagares/${row.original.id}`"
              />
            </div>
          </template>
        </UTable>

        <div
          v-if="totalPages > 1"
          class="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-t border-border"
        >
          <p class="text-sm text-muted-foreground">
            Página {{ page }} de {{ totalPages }}
          </p>
          <div class="flex gap-2">
            <UButton
              size="sm"
              color="neutral"
              variant="outline"
              :disabled="page <= 1 || refreshing"
              label="Anterior"
              @click="page--"
            />
            <UButton
              size="sm"
              color="neutral"
              variant="outline"
              :disabled="page >= totalPages || refreshing"
              label="Siguiente"
              @click="page++"
            />
          </div>
        </div>
      </template>
    </UPageCard>
  </div>
</template>
