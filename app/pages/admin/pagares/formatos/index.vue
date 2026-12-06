<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { TableColumn } from "@nuxt/ui";
import { usePagaresFormatos } from "~/composables/admin/usePagaresFormatos";
import type { KiaiPagareFormatoResumen } from "~~/shared/types/kiai-pagares";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

useSeoMeta({
  title: "Formatos de pagaré | Comfaca Crédito"
});

const { isAdministrator } = usePermissions();
const { ready } = useSession();
await ready;
if (!isAdministrator.value) {
  await navigateTo("/dash");
}

const { listarFormatos } = usePagaresFormatos();

const loading = ref(true);
const refreshing = ref(false);
const error = ref("");
const formatos = ref<KiaiPagareFormatoResumen[]>([]);
const filtroBusqueda = ref("");

const columns: TableColumn<KiaiPagareFormatoResumen>[] = [
  { accessorKey: "nombre", header: "Nombre" },
  { accessorKey: "id", header: "ID de formato" },
  { id: "acciones", header: "" }
];

const formatosFiltrados = computed(() => {
  const q = filtroBusqueda.value.trim().toLowerCase();
  if (!q) return formatos.value;
  return formatos.value.filter(
    f => f.nombre.toLowerCase().includes(q) || f.id.toLowerCase().includes(q)
  );
});

const cargar = async (forceRefresh = false) => {
  if (forceRefresh) {
    refreshing.value = true;
  } else {
    loading.value = true;
  }
  error.value = "";

  try {
    formatos.value = await listarFormatos(forceRefresh);
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    error.value = err?.data?.statusMessage
      || err?.data?.message
      || err?.message
      || "Error al consultar formatos de pagaré en KIAI";
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
};

onMounted(() => {
  void cargar(false);
});
</script>

<template>
  <div class="mx-auto max-w-7xl px-4 py-6 sm:py-8 space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-foreground">
          Formatos de pagaré
        </h1>
        <p class="text-sm text-muted-foreground mt-1">
          Consulta los formatos vigentes configurados en el portal KIAI (solo lectura).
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
      title="No se pudieron cargar los formatos"
      :description="error"
    />

    <UPageCard :ui="{ container: 'p-0 sm:p-0' }">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3 w-full px-4 sm:px-6 py-4">
          <div>
            <h2 class="text-base font-semibold">
              Formatos disponibles
            </h2>
            <p class="text-sm text-muted-foreground">
              {{ formatosFiltrados.length }} de {{ formatos.length }} formato{{
                formatos.length === 1 ? "" : "s"
              }}
            </p>
          </div>
          <UInput
            v-model="filtroBusqueda"
            icon="i-lucide-search"
            placeholder="Buscar por nombre o ID…"
            class="w-full sm:w-72"
          />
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
          Consultando formatos en KIAI…
        </p>
      </div>

      <div
        v-else-if="formatos.length === 0 && !error"
        class="py-12 text-center text-sm text-muted-foreground"
      >
        No hay formatos de pagaré configurados para esta empresa en KIAI.
      </div>

      <div
        v-else-if="formatosFiltrados.length === 0"
        class="py-10 text-center text-sm text-muted-foreground"
      >
        Ningún formato coincide con la búsqueda.
      </div>

      <UTable
        v-else
        :data="formatosFiltrados"
        :columns="columns"
        class="w-full"
      >
        <template #nombre-cell="{ row }">
          <span class="font-medium text-foreground">{{ row.original.nombre }}</span>
        </template>
        <template #id-cell="{ row }">
          <span class="font-mono text-xs text-muted-foreground">{{ row.original.id }}</span>
        </template>
        <template #acciones-cell="{ row }">
          <div class="flex justify-end">
            <UButton
              size="sm"
              color="primary"
              variant="soft"
              icon="i-lucide-eye"
              label="Ver detalle"
              :to="`/admin/pagares/formatos/${row.original.id}`"
            />
          </div>
        </template>
      </UTable>
    </UPageCard>
  </div>
</template>
