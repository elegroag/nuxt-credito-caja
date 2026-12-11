<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import type { TableColumn } from "@nuxt/ui";
import { usePagares } from "~/composables/admin/usePagares";
import { usePagaresFormatos } from "~/composables/admin/usePagaresFormatos";
import {
  usePagareSolicitud,
  type PagareSolicitudEstado,
  type PagareSolicitudFirmante
} from "~/composables/admin/usePagareSolicitud";
import {
  KIAI_PAGARE_ESTADOS_CON_PDF,
  type KiaiPagareFormatoDetalle,
  type KiaiPagareFormatoResumen,
  type PagareEmitidoLocal
} from "~~/shared/types/kiai-pagares";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

useSeoMeta({
  title: "Pagaré de Solicitud | Comfaca Crédito"
});

const route = useRoute();
const { ready } = useSession();
const { obtenerEstado, emitirPagare } = usePagareSolicitud();
const { listarFormatos, obtenerFormato } = usePagaresFormatos();
const { descargarPdf } = usePagares();

const solicitudId = computed(() => String(route.params.id || "").trim());
const loading = ref(true);
const refreshing = ref(false);
const downloadingId = ref<string | null>(null);
const error = ref("");
const successMsg = ref("");
const estadoData = ref<PagareSolicitudEstado | null>(null);

const vigente = computed(() => estadoData.value?.vigente ?? null);
const firmantes = computed(() => estadoData.value?.firmantes ?? []);
const pagares = computed(() => estadoData.value?.pagares ?? []);

const puedeDescargarPdf = (estado: string) => KIAI_PAGARE_ESTADOS_CON_PDF.includes(estado);

const columns: TableColumn<PagareEmitidoLocal>[] = [
  { accessorKey: "numero", header: "Nº" },
  { accessorKey: "referencia", header: "Referencia" },
  { accessorKey: "formato_nombre", header: "Formato" },
  { accessorKey: "estado", header: "Estado" },
  { accessorKey: "emitido_por", header: "Emitido por" },
  { accessorKey: "created_at", header: "Fecha" },
  { id: "acciones", header: "" }
];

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

const cargar = async (refresh = false) => {
  if (!solicitudId.value) return;
  if (refresh) refreshing.value = true;
  else loading.value = true;
  error.value = "";

  try {
    await ready;
    estadoData.value = await obtenerEstado(solicitudId.value, refresh);
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    error.value =
      err?.data?.statusMessage || err?.data?.message || err?.message || "Error cargando pagarés";
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
};

const onDescargar = async (pagare: PagareEmitidoLocal) => {
  downloadingId.value = pagare.kiai_pagare_id;
  error.value = "";
  try {
    await descargarPdf(pagare.kiai_pagare_id, `pagare-${pagare.numero || pagare.referencia}.pdf`);
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    error.value =
      err?.data?.statusMessage || err?.data?.message || err?.message || "Error descargando PDF";
  } finally {
    downloadingId.value = null;
  }
};

// Modal de emisión
const modalOpen = ref(false);
const loadingFormatos = ref(false);
const loadingDetalleFormato = ref(false);
const emitiendo = ref(false);
const modalError = ref("");
const formatos = ref<KiaiPagareFormatoResumen[]>([]);
const formatoSeleccionadoId = ref("");
const formatoDetalle = ref<KiaiPagareFormatoDetalle | null>(null);
const nombrePagare = ref("");

const formatoOptions = computed(() =>
  formatos.value.map((f) => ({ value: f.id, label: f.nombre }))
);

const esRolDeudor = (rol: string | null | undefined) => {
  const r = (rol || "").toUpperCase();
  return r === "SOLICITANTE" || r === "DEUDOR" || r === "TITULAR";
};

const esRolCodeudor = (rol: string | null | undefined) => {
  const r = (rol || "").toUpperCase();
  return (
    r.includes("CODEUDOR") || r.includes("CO-DEUDOR") || r.includes("GARANTE") || r.includes("AVAL")
  );
};

const previewMapeo = computed(
  (): {
    ok: boolean;
    error: string | null;
    filas: {
      casilla: string;
      rolCasilla: string;
      etiquetaCasilla: string | null;
      firmante: PagareSolicitudFirmante;
    }[];
  } => {
    if (!formatoDetalle.value) {
      return { ok: false, error: null, filas: [] };
    }
    const lista = firmantes.value;
    if (lista.length === 0) {
      return { ok: false, error: "La solicitud no tiene firmantes registrados.", filas: [] };
    }

    const deudorIdx = lista.findIndex((f) => esRolDeudor(f.rol));
    const deudor = lista[deudorIdx >= 0 ? deudorIdx : 0]!;
    const codeudores = lista.filter(
      (f) => f.id !== deudor.id && (esRolCodeudor(f.rol) || !esRolDeudor(f.rol))
    );

    if (!deudor.email?.trim()) {
      return {
        ok: false,
        error: "El solicitante (deudor) debe tener correo electrónico.",
        filas: []
      };
    }

    const casillas = formatoDetalle.value.casillas || [];
    if (casillas.length === 0) {
      return {
        ok: true,
        error: null,
        filas: [
          {
            casilla: "deudor",
            rolCasilla: "DEUDOR",
            etiquetaCasilla: "Deudor",
            firmante: deudor
          }
        ]
      };
    }

    const casillaDeudorIdx = casillas.findIndex(
      (c) => c.rol?.toUpperCase() === "DEUDOR" || c.clave.toLowerCase() === "deudor"
    );
    const casillaDeudor = casillas[casillaDeudorIdx >= 0 ? casillaDeudorIdx : 0]!;
    const casillasCodeudor = casillas.filter((c) => c.clave !== casillaDeudor.clave);

    if (casillasCodeudor.length > codeudores.length) {
      return {
        ok: false,
        error: `El formato requiere ${casillasCodeudor.length} codeudor(es) (${casillasCodeudor.map((c) => c.clave).join(", ")}), pero la solicitud solo tiene ${codeudores.length}.`,
        filas: []
      };
    }

    const asignados = codeudores.slice(0, casillasCodeudor.length);
    if (asignados.some((f) => !f.email?.trim())) {
      return {
        ok: false,
        error: "Los codeudores asignados a casillas deben tener correo electrónico.",
        filas: []
      };
    }

    return {
      ok: true,
      error: null,
      filas: [
        {
          casilla: casillaDeudor.clave,
          rolCasilla: casillaDeudor.rol || "DEUDOR",
          etiquetaCasilla: casillaDeudor.etiqueta,
          firmante: deudor
        },
        ...casillasCodeudor.map((c, i) => ({
          casilla: c.clave,
          rolCasilla: c.rol || "CODEUDOR",
          etiquetaCasilla: c.etiqueta,
          firmante: asignados[i]!
        }))
      ]
    };
  }
);

const espaciosPlantilla = computed(() => formatoDetalle.value?.espacios ?? []);
const casillasPlantilla = computed(() => formatoDetalle.value?.casillas ?? []);

const abrirModalEmitir = async () => {
  modalError.value = "";
  successMsg.value = "";
  formatoSeleccionadoId.value = "";
  formatoDetalle.value = null;
  nombrePagare.value = `Pagaré solicitud ${solicitudId.value}`;
  modalOpen.value = true;

  loadingFormatos.value = true;
  try {
    formatos.value = await listarFormatos(false);
    if (formatos.value.length === 1) {
      formatoSeleccionadoId.value = formatos.value[0]!.id;
    }
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    modalError.value =
      err?.data?.statusMessage ||
      err?.data?.message ||
      err?.message ||
      "No se pudieron cargar los formatos de KIAI";
  } finally {
    loadingFormatos.value = false;
  }
};

watch(formatoSeleccionadoId, async (newId) => {
  formatoDetalle.value = null;
  modalError.value = "";
  if (!newId) return;

  loadingDetalleFormato.value = true;
  try {
    formatoDetalle.value = await obtenerFormato(newId, false);
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    modalError.value =
      err?.data?.statusMessage ||
      err?.data?.message ||
      err?.message ||
      "No se pudo consultar el detalle del formato";
  } finally {
    loadingDetalleFormato.value = false;
  }
});

const confirmarEmision = async () => {
  if (!formatoSeleccionadoId.value || !previewMapeo.value.ok) return;
  emitiendo.value = true;
  modalError.value = "";

  try {
    const res = await emitirPagare(solicitudId.value, {
      formatoId: formatoSeleccionadoId.value,
      nombre: nombrePagare.value.trim() || undefined
    });
    modalOpen.value = false;
    successMsg.value = res.message;
    await cargar(false);
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string; message?: string }; message?: string };
    modalError.value =
      err?.data?.statusMessage ||
      err?.data?.message ||
      err?.message ||
      "Error al emitir el pagaré en KIAI";
  } finally {
    emitiendo.value = false;
  }
};

onMounted(() => {
  void cargar(false);
});
</script>

<template>
  <div class="mx-auto max-w-7xl px-4 py-6 sm:py-8 space-y-6">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <UButton
          :to="`/admin/solicitudes/show/${solicitudId}`"
          variant="outline"
          icon="i-lucide-chevron-left"
          label="Volver"
          class="shrink-0"
        />
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-foreground">Pagaré en blanco</h1>
          <p class="text-sm text-muted-foreground mt-0.5">
            Solicitud {{ solicitudId }}
            <span v-if="estadoData?.solicitud.estado">
              · Estado crédito: {{ estadoData.solicitud.estado }}
            </span>
          </p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          color="neutral"
          variant="outline"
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

    <UAlert
      v-if="estadoData?.refreshWarning"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="Sincronización parcial con KIAI"
      :description="estadoData.refreshWarning"
    />

    <UAlert
      v-if="successMsg"
      color="success"
      variant="subtle"
      icon="i-lucide-check-circle"
      :title="successMsg"
    />

    <div
      v-if="loading"
      class="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground"
    >
      <UIcon name="i-lucide-loader-circle" class="w-7 h-7 animate-spin text-primary" />
      <p class="text-sm">Cargando pagarés de la solicitud…</p>
    </div>

    <template v-else-if="estadoData">
      <!-- Card Pagaré KIAI vigente -->
      <UPageCard title="Pagaré KIAI vigente">
        <div
          v-if="!vigente"
          class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <p class="text-sm text-muted-foreground">
            Esta solicitud no tiene un pagaré vigente en KIAI. Emite uno en blanco desde un formato
            configurado.
          </p>
          <UButton
            color="primary"
            icon="i-lucide-scroll-text"
            label="Emitir pagaré"
            class="shrink-0"
            @click="abrirModalEmitir"
          />
        </div>

        <div v-else class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <p class="text-xs text-muted-foreground">Estado</p>
            <div class="mt-1">
              <UBadge :color="colorEstado(vigente.estado)" variant="subtle">
                {{ vigente.estado }}
              </UBadge>
            </div>
          </div>
          <div>
            <p class="text-xs text-muted-foreground">Referencia / Número</p>
            <p class="text-sm font-mono font-medium mt-1">
              {{ vigente.referencia }}
              <span v-if="vigente.numero != null"> · #{{ vigente.numero }}</span>
            </p>
          </div>
          <div>
            <p class="text-xs text-muted-foreground">Formato</p>
            <p class="text-sm font-medium mt-1">
              {{ vigente.formato_nombre || vigente.formato_id }}
            </p>
          </div>
          <div class="md:col-span-3 flex flex-wrap items-center gap-2 pt-2 border-t border-border">
            <UButton
              color="primary"
              variant="soft"
              size="sm"
              icon="i-lucide-eye"
              label="Ver detalle en KIAI"
              :to="`/admin/pagares/${vigente.kiai_pagare_id}`"
            />
            <UButton
              v-if="puedeDescargarPdf(vigente.estado)"
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-download"
              label="Descargar PDF"
              :loading="downloadingId === vigente.kiai_pagare_id"
              @click="onDescargar(vigente)"
            />
          </div>
        </div>
      </UPageCard>

      <!-- Historial local -->
      <UPageCard
        title="Historial de pagarés emitidos"
        :ui="pagares.length === 0 ? undefined : { container: 'p-0 sm:p-0' }"
      >
        <div
          v-if="pagares.length === 0"
          class="flex min-h-28 items-center justify-center text-center text-sm text-muted-foreground"
        >
          No hay registros de pagarés emitidos para esta solicitud.
        </div>

        <UTable v-else :data="pagares" :columns="columns" class="w-full">
          <template #numero-cell="{ row }">
            <span class="font-mono text-sm">{{ row.original.numero ?? "—" }}</span>
          </template>
          <template #referencia-cell="{ row }">
            <span class="font-mono text-xs">{{ row.original.referencia }}</span>
          </template>
          <template #formato_nombre-cell="{ row }">
            <span class="text-sm">{{
              row.original.formato_nombre || row.original.formato_id
            }}</span>
          </template>
          <template #estado-cell="{ row }">
            <UBadge :color="colorEstado(row.original.estado)" variant="subtle">
              {{ row.original.estado }}
            </UBadge>
          </template>
          <template #emitido_por-cell="{ row }">
            <span class="text-sm text-muted-foreground">{{ row.original.emitido_por || "—" }}</span>
          </template>
          <template #created_at-cell="{ row }">
            <span class="text-sm text-muted-foreground">{{
              formatearFecha(row.original.created_at)
            }}</span>
          </template>
          <template #acciones-cell="{ row }">
            <div class="flex justify-end gap-2">
              <UButton
                v-if="puedeDescargarPdf(row.original.estado)"
                size="sm"
                color="neutral"
                variant="outline"
                icon="i-lucide-download"
                :loading="downloadingId === row.original.kiai_pagare_id"
                @click="onDescargar(row.original)"
              />
              <UButton
                size="sm"
                color="primary"
                variant="soft"
                icon="i-lucide-eye"
                label="Ver"
                :to="`/admin/pagares/${row.original.kiai_pagare_id}`"
              />
            </div>
          </template>
        </UTable>
      </UPageCard>
    </template>

    <!-- Modal de emisión -->
    <UModal
      v-model:open="modalOpen"
      title="Emitir pagaré en blanco"
      description="Selecciona el formato KIAI. Los firmantes de la solicitud se mapearán automáticamente a las casillas."
      icon="i-lucide-scroll-text"
      class="max-w-2xl"
    >
      <template #body>
        <div class="space-y-4">
          <UAlert
            v-if="modalError"
            color="error"
            variant="soft"
            icon="i-lucide-alert-circle"
            :description="modalError"
          />

          <UFormField label="Plantilla / Formato KIAI" required>
            <USelect
              v-model="formatoSeleccionadoId"
              :items="formatoOptions"
              value-key="value"
              label-key="label"
              :loading="loadingFormatos"
              placeholder="Seleccionar formato de pagaré"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Nombre del pagaré (opcional)">
            <UInput
              v-model="nombrePagare"
              placeholder="Ej. Pagaré solicitud 000002-202603-01"
              class="w-full"
            />
          </UFormField>

          <div
            v-if="loadingDetalleFormato"
            class="flex items-center gap-2 text-sm text-muted-foreground py-2"
          >
            <UIcon name="i-lucide-loader-circle" class="w-4 h-4 animate-spin" />
            Consultando casillas del formato…
          </div>

          <template v-else-if="formatoDetalle">
            <div class="space-y-3 rounded-lg border border-border p-3">
              <p class="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Etiquetas de la plantilla ({{ formatoDetalle.metodoFirma }})
              </p>

              <div>
                <p class="text-xs text-muted-foreground mb-1.5">Casillas de firma</p>
                <div v-if="casillasPlantilla.length === 0" class="text-sm text-muted-foreground">
                  Sin casillas definidas: se usará la casilla <span class="font-mono">deudor</span>.
                </div>
                <div v-else class="flex flex-wrap gap-2">
                  <UBadge
                    v-for="c in casillasPlantilla"
                    :key="c.clave"
                    color="neutral"
                    variant="subtle"
                    class="font-normal"
                  >
                    <span class="font-mono">{{ c.clave }}</span>
                    <span class="mx-1 text-muted-foreground">·</span>
                    {{ c.etiqueta || c.rol || "Sin etiqueta" }}
                  </UBadge>
                </div>
              </div>

              <div>
                <p class="text-xs text-muted-foreground mb-1.5">
                  Espacios en blanco (se llenan después de firmar)
                </p>
                <div v-if="espaciosPlantilla.length === 0" class="text-sm text-muted-foreground">
                  Esta plantilla no define espacios a llenar.
                </div>
                <div v-else class="flex flex-wrap gap-2">
                  <UBadge
                    v-for="e in espaciosPlantilla"
                    :key="e.clave"
                    :color="e.obligatorio ? 'warning' : 'neutral'"
                    variant="subtle"
                    class="font-normal"
                  >
                    <span class="font-mono">{{ e.clave }}</span>
                    <span class="mx-1 text-muted-foreground">·</span>
                    {{ e.etiqueta || e.tipo }}
                    <span v-if="e.obligatorio" class="ml-1 text-[10px] uppercase">req</span>
                  </UBadge>
                </div>
              </div>
            </div>

            <UAlert
              v-if="previewMapeo.error"
              color="warning"
              variant="subtle"
              icon="i-lucide-triangle-alert"
              title="No se puede emitir con este formato"
              :description="previewMapeo.error"
            />

            <div v-else-if="previewMapeo.filas.length > 0" class="space-y-2">
              <p class="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Firmantes asignados a casillas
              </p>
              <div class="divide-y divide-border rounded-lg border border-border">
                <div
                  v-for="fila in previewMapeo.filas"
                  :key="fila.casilla"
                  class="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
                >
                  <div class="min-w-0">
                    <p class="font-medium text-foreground truncate">
                      {{ fila.firmante.nombre_completo }}
                    </p>
                    <p class="text-xs text-muted-foreground truncate">
                      {{ fila.firmante.email }} · Doc: {{ fila.firmante.numero_documento }} · Rol:
                      {{ fila.firmante.rol }}
                    </p>
                  </div>
                  <div class="shrink-0 text-right space-y-1">
                    <UBadge color="primary" variant="subtle" class="font-mono">
                      {{ fila.casilla }}
                    </UBadge>
                    <p class="text-[11px] text-muted-foreground">
                      {{ fila.etiquetaCasilla || fila.rolCasilla }}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </div>
      </template>

      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            variant="ghost"
            color="neutral"
            :disabled="emitiendo"
            label="Cancelar"
            @click="modalOpen = false"
          />
          <UButton
            color="primary"
            icon="i-lucide-send"
            label="Emitir y enviar a firma"
            :loading="emitiendo"
            :disabled="!formatoSeleccionadoId || !previewMapeo.ok || loadingDetalleFormato"
            @click="confirmarEmision"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
