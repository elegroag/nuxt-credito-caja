<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { TableColumn } from "@nuxt/ui";
import { usePagaresFormatos } from "~/composables/admin/usePagaresFormatos";
import type {
  KiaiPagareFormatoCasilla,
  KiaiPagareFormatoDetalle,
  KiaiPagareFormatoEspacio
} from "~~/shared/types/kiai-pagares";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

useSeoMeta({
  title: "Detalle formato de pagaré | Comfaca Crédito"
});

const { isAdministrator } = usePermissions();
const { ready } = useSession();
await ready;
if (!isAdministrator.value) {
  await navigateTo("/dash");
}

const route = useRoute();
const { obtenerFormato } = usePagaresFormatos();

const formatoId = computed(() => String(route.params.id || "").trim());
const loading = ref(true);
const refreshing = ref(false);
const error = ref("");
const formato = ref<KiaiPagareFormatoDetalle | null>(null);

const casillasColumns: TableColumn<KiaiPagareFormatoCasilla>[] = [
  { accessorKey: "clave", header: "Clave" },
  { accessorKey: "rol", header: "Rol" },
  { accessorKey: "etiqueta", header: "Etiqueta" }
];

const espaciosColumns: TableColumn<KiaiPagareFormatoEspacio>[] = [
  { accessorKey: "clave", header: "Clave" },
  { accessorKey: "etiqueta", header: "Etiqueta" },
  { accessorKey: "tipo", header: "Tipo" },
  { id: "obligatorio", header: "Obligatorio" },
  { accessorKey: "largoMaximo", header: "Largo máx." }
];

const cargar = async (forceRefresh = false) => {
  if (!formatoId.value) {
    error.value = "ID de formato inválido";
    loading.value = false;
    return;
  }

  if (forceRefresh) {
    refreshing.value = true;
  } else {
    loading.value = true;
  }
  error.value = "";

  try {
    formato.value = await obtenerFormato(formatoId.value, forceRefresh);
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    error.value = err?.data?.statusMessage
      || err?.data?.message
      || err?.message
      || "Error al consultar el detalle del formato en KIAI";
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
      <div class="flex items-center gap-3">
        <UButton
          to="/admin/pagares/formatos"
          color="neutral"
          variant="ghost"
          icon="i-lucide-arrow-left"
          label="Volver"
        />
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-foreground">
            {{ formato?.nombre || "Detalle de formato" }}
          </h1>
          <p class="text-xs font-mono text-muted-foreground mt-0.5">
            {{ formatoId }}
          </p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UBadge
          v-if="formato?.metodoFirma"
          color="primary"
          variant="subtle"
        >
          Firma: {{ formato.metodoFirma }}
        </UBadge>
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-refresh-cw"
          :loading="refreshing"
          label="Actualizar"
          @click="cargar(true)"
        />
      </div>
    </div>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="No se pudo cargar el formato"
      :description="error"
    />

    <div
      v-else-if="loading"
      class="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="w-7 h-7 animate-spin text-primary"
      />
      <p class="text-sm">
        Consultando detalle del formato en KIAI…
      </p>
    </div>

    <template v-else-if="formato">
      <!-- Casillas de firma -->
      <UPageCard :ui="{ container: 'p-0 sm:p-0' }">
        <template #header>
          <div class="px-4 sm:px-6 py-4">
            <h2 class="text-base font-semibold">
              Casillas de firma ({{ formato.casillas?.length || 0 }})
            </h2>
            <p class="text-sm text-muted-foreground">
              Firmantes requeridos al emitir un pagaré con este formato.
            </p>
          </div>
        </template>
        <div
          v-if="!formato.casillas || formato.casillas.length === 0"
          class="py-8 text-center text-sm text-muted-foreground"
        >
          Sin casillas definidas (se firmará solo con el deudor en hoja de evidencias).
        </div>
        <UTable
          v-else
          :data="formato.casillas"
          :columns="casillasColumns"
          class="w-full"
        >
          <template #clave-cell="{ row }">
            <span class="font-mono text-xs">{{ row.original.clave }}</span>
          </template>
          <template #rol-cell="{ row }">
            <UBadge
              color="info"
              variant="subtle"
            >
              {{ row.original.rol }}
            </UBadge>
          </template>
          <template #etiqueta-cell="{ row }">
            <span>{{ row.original.etiqueta || "—" }}</span>
          </template>
        </UTable>
      </UPageCard>

      <!-- Espacios en blanco -->
      <UPageCard :ui="{ container: 'p-0 sm:p-0' }">
        <template #header>
          <div class="px-4 sm:px-6 py-4">
            <h2 class="text-base font-semibold">
              Espacios en blanco ({{ formato.espacios?.length || 0 }})
            </h2>
            <p class="text-sm text-muted-foreground">
              Campos que se llenan después de firmado el pagaré.
            </p>
          </div>
        </template>
        <div
          v-if="!formato.espacios || formato.espacios.length === 0"
          class="py-8 text-center text-sm text-muted-foreground"
        >
          Este formato no tiene espacios en blanco configurados.
        </div>
        <UTable
          v-else
          :data="formato.espacios"
          :columns="espaciosColumns"
          class="w-full"
        >
          <template #clave-cell="{ row }">
            <span class="font-mono text-xs">{{ row.original.clave }}</span>
          </template>
          <template #etiqueta-cell="{ row }">
            <span>{{ row.original.etiqueta || "—" }}</span>
          </template>
          <template #tipo-cell="{ row }">
            <UBadge
              color="neutral"
              variant="subtle"
            >
              {{ row.original.tipo }}
            </UBadge>
          </template>
          <template #obligatorio-cell="{ row }">
            <UBadge
              :color="row.original.obligatorio ? 'warning' : 'neutral'"
              variant="subtle"
            >
              {{ row.original.obligatorio ? "Sí" : "No" }}
            </UBadge>
          </template>
          <template #largoMaximo-cell="{ row }">
            <span>{{ row.original.largoMaximo ?? "—" }}</span>
          </template>
        </UTable>
      </UPageCard>

      <!-- Tablas -->
      <UPageCard
        v-if="formato.tablas && formato.tablas.length > 0"
        :ui="{ container: 'p-0 sm:p-0' }"
      >
        <template #header>
          <div class="px-4 sm:px-6 py-4">
            <h2 class="text-base font-semibold">
              Tablas ({{ formato.tablas.length }})
            </h2>
            <p class="text-sm text-muted-foreground">
              Estructuras tabulares configuradas en el formato.
            </p>
          </div>
        </template>
        <div class="divide-y divide-default">
          <div
            v-for="tabla in formato.tablas"
            :key="tabla.clave"
            class="px-4 sm:px-6 py-4 space-y-2"
          >
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">{{ tabla.clave }}</span>
              <span
                v-if="tabla.etiqueta"
                class="text-sm text-foreground"
              >{{ tabla.etiqueta }}</span>
            </div>
            <pre class="text-xs font-mono bg-muted/40 rounded-lg p-3 overflow-x-auto">{{
              JSON.stringify(tabla, null, 2)
            }}</pre>
          </div>
        </div>
      </UPageCard>
    </template>
  </div>
</template>
