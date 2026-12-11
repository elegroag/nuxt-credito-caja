<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { TableColumn } from "@nuxt/ui";
import { usePagares } from "~/composables/admin/usePagares";
import {
  KIAI_PAGARE_ESTADOS_CON_PDF,
  type KiaiPagareDetalle,
  type KiaiPagareFirmante
} from "~~/shared/types/kiai-pagares";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

useSeoMeta({
  title: "Detalle de pagaré | Comfaca Crédito"
});

const { isAdministrator, hasPermission } = usePermissions();
const { ready } = useSession();
await ready;
if (!isAdministrator.value && !hasPermission("pagares.view")) {
  await navigateTo("/dash");
}

const route = useRoute();
const { obtenerPagare, descargarPdf } = usePagares();

const pagareId = computed(() => String(route.params.id || "").trim());
const loading = ref(true);
const refreshing = ref(false);
const downloading = ref(false);
const error = ref("");
const pagare = ref<KiaiPagareDetalle | null>(null);

const firmantesColumns: TableColumn<KiaiPagareFirmante>[] = [
  { accessorKey: "nombre", header: "Nombre" },
  { accessorKey: "correo", header: "Correo" },
  { accessorKey: "rol", header: "Rol" },
  { id: "firmo", header: "Firmó" },
  { accessorKey: "firmadoEn", header: "Firmado en" }
];

const camposLlenado = computed(() => {
  const campos = pagare.value?.llenado?.campos;
  if (!campos) return [];
  return Object.entries(campos).map(([clave, valor]) => ({ clave, valor }));
});

const puedeDescargarPdf = computed(
  () => !!pagare.value && KIAI_PAGARE_ESTADOS_CON_PDF.includes(pagare.value.estado)
);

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

const cargar = async (force = false) => {
  if (!pagareId.value) {
    error.value = "ID de pagaré inválido";
    loading.value = false;
    return;
  }

  if (force) refreshing.value = true;
  else loading.value = true;
  error.value = "";

  try {
    pagare.value = await obtenerPagare(pagareId.value);
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    error.value = err?.data?.statusMessage
      || err?.data?.message
      || err?.message
      || "Error al consultar el detalle del pagaré en KIAI";
    pagare.value = null;
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
};

const onDescargar = async () => {
  if (!pagare.value) return;
  downloading.value = true;
  error.value = "";
  try {
    await descargarPdf(
      pagare.value.id,
      `pagare-${pagare.value.numero || pagare.value.id}.pdf`
    );
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    error.value = err?.data?.statusMessage
      || err?.data?.message
      || err?.message
      || "No se pudo descargar el PDF (puede no estar disponible aún)";
  } finally {
    downloading.value = false;
  }
};

onMounted(() => {
  void cargar(false);
});
</script>

<template>
  <div class="mx-auto max-w-7xl px-4 py-6 sm:py-8 space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-3 min-w-0">
        <UButton
          to="/admin/pagares"
          variant="outline"
          icon="i-lucide-chevron-left"
          label="Volver"
          class="shrink-0"
        />
        <div class="min-w-0">
          <h1 class="text-2xl font-bold tracking-tight text-foreground truncate">
            {{ pagare?.nombre || "Detalle de pagaré" }}
          </h1>
          <p class="text-xs font-mono text-muted-foreground mt-0.5 truncate">
            {{ pagareId }}
          </p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UBadge
          v-if="pagare?.estado"
          :color="colorEstado(pagare.estado)"
          variant="subtle"
        >
          {{ pagare.estado }}
        </UBadge>
        <UButton
          v-if="puedeDescargarPdf"
          color="primary"
          variant="soft"
          icon="i-lucide-download"
          label="Descargar PDF"
          :loading="downloading"
          @click="onDescargar"
        />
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
      title="Error"
      :description="error"
    />

    <div
      v-if="loading"
      class="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="w-7 h-7 animate-spin text-primary"
      />
      <p class="text-sm">
        Consultando pagaré en KIAI…
      </p>
    </div>

    <template v-else-if="pagare">
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <UPageCard>
          <p class="text-xs text-muted-foreground">
            Número
          </p>
          <p class="text-lg font-semibold font-mono mt-1">
            {{ pagare.numero }}
          </p>
        </UPageCard>
        <UPageCard>
          <p class="text-xs text-muted-foreground">
            Referencia
          </p>
          <p class="text-lg font-semibold font-mono mt-1 break-all">
            {{ pagare.referencia || "—" }}
          </p>
        </UPageCard>
        <UPageCard>
          <p class="text-xs text-muted-foreground">
            Método de firma
          </p>
          <p class="text-lg font-semibold mt-1">
            {{ pagare.metodoFirma || "—" }}
          </p>
        </UPageCard>
        <UPageCard>
          <p class="text-xs text-muted-foreground">
            Formato
          </p>
          <p class="text-sm font-medium mt-1">
            {{ pagare.formatoNombre }}
          </p>
          <p class="text-xs font-mono text-muted-foreground mt-1 break-all">
            {{ pagare.formatoId }}
          </p>
        </UPageCard>
        <UPageCard>
          <p class="text-xs text-muted-foreground">
            Fechas
          </p>
          <div class="mt-2 space-y-1 text-sm">
            <p>Creado: {{ formatearFecha(pagare.creadoEn) }}</p>
            <p>Firmado: {{ formatearFecha(pagare.firmadoEn) }}</p>
            <p>Llenado: {{ formatearFecha(pagare.llenadoEn) }}</p>
          </div>
        </UPageCard>
        <UPageCard>
          <p class="text-xs text-muted-foreground">
            Huella vigente (SHA-256)
          </p>
          <p class="text-xs font-mono text-muted-foreground mt-2 break-all">
            {{ pagare.huellaVigente || "—" }}
          </p>
        </UPageCard>
      </div>

      <UPageCard title="Firmantes">
        <UTable
          :data="pagare.firmantes || []"
          :columns="firmantesColumns"
          class="w-full"
        >
          <template #firmo-cell="{ row }">
            <UBadge
              :color="row.original.firmo ? 'success' : 'warning'"
              variant="subtle"
            >
              {{ row.original.firmo ? "Sí" : "Pendiente" }}
            </UBadge>
          </template>
          <template #firmadoEn-cell="{ row }">
            {{ formatearFecha(row.original.firmadoEn) }}
          </template>
        </UTable>
      </UPageCard>

      <UPageCard
        v-if="pagare.llenado"
        title="Llenado"
      >
        <p class="text-sm text-muted-foreground mb-4">
          En {{ formatearFecha(pagare.llenado.en) }}
          <span v-if="pagare.llenado.huellaEnBlanco">
            · Huella en blanco:
            <span class="font-mono text-xs">{{ pagare.llenado.huellaEnBlanco }}</span>
          </span>
        </p>
        <div
          v-if="camposLlenado.length"
          class="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <div
            v-for="campo in camposLlenado"
            :key="campo.clave"
            class="rounded-lg border border-border p-3"
          >
            <p class="text-xs text-muted-foreground">
              {{ campo.clave }}
            </p>
            <p class="text-sm font-medium mt-1">
              {{ campo.valor }}
            </p>
          </div>
        </div>
      </UPageCard>

      <UPageCard
        v-if="pagare.cierre"
        title="Cierre"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <p class="text-xs text-muted-foreground">
              Motivo
            </p>
            <p class="font-medium mt-1">
              {{ pagare.cierre.motivo || "—" }}
            </p>
          </div>
          <div>
            <p class="text-xs text-muted-foreground">
              Fecha
            </p>
            <p class="font-medium mt-1">
              {{ formatearFecha(typeof pagare.cierre.en === "string" ? pagare.cierre.en : null) }}
            </p>
          </div>
          <div
            v-if="pagare.cierre.observacion"
            class="sm:col-span-2"
          >
            <p class="text-xs text-muted-foreground">
              Observación
            </p>
            <p class="mt-1">
              {{ pagare.cierre.observacion }}
            </p>
          </div>
        </div>
      </UPageCard>
    </template>
  </div>
</template>
