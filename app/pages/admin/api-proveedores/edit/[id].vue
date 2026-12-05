<script setup lang="ts">
import { onMounted } from "vue";
import { useApiProveedorForm } from "~/composables/admin/useApiProveedorForm";
import { API_PROVEEDOR_AMBIENTE, API_PROVEEDOR_TIPO_AUTH } from "~~/shared/types/api-proveedores";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

const route = useRoute();
const { form, loading, saving, errors, hasPassword, loadProveedor, updateProveedor, goBack } =
  useApiProveedorForm();

const opcionesAuth = API_PROVEEDOR_TIPO_AUTH.map((v) => ({ label: v, value: v }));
const opcionesAmbiente = API_PROVEEDOR_AMBIENTE.map((v) => ({
  label: v === "development" ? "Development" : "Production",
  value: v
}));
const opcionesActivo = [
  { label: "Activo", value: true },
  { label: "Inactivo", value: false }
];

const proveedorId = Number(route.params.id);

onMounted(async () => {
  if (!Number.isFinite(proveedorId) || proveedorId <= 0) {
    errors.value.general = "ID inválido";
    return;
  }
  await loadProveedor(proveedorId);
});
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-6 sm:py-8 space-y-6">
    <div class="flex items-center gap-4">
      <UButton variant="ghost" color="neutral" icon="i-lucide-arrow-left" @click="goBack()" />
      <div>
        <h1 class="text-xl font-semibold text-foreground">Editar Api Proveedor</h1>
        <p class="text-sm text-muted-foreground">Actualiza la configuración del servicio externo</p>
      </div>
    </div>

    <div
      v-if="loading"
      class="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground"
    >
      <UIcon name="i-lucide-loader-circle" class="w-8 h-8 animate-spin text-primary" />
      <p class="text-sm">Cargando…</p>
    </div>

    <template v-else>
      <UAlert
        v-if="errors.general"
        color="error"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        :title="errors.general"
      />

      <form class="space-y-6" @submit.prevent="updateProveedor(proveedorId)">
        <UPageCard
          title="Datos del proveedor"
          description="Identificación y conexión."
          :ui="{ container: 'sm:p-6' }"
        >
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <UFormField label="Código" required :error="errors.codigo">
              <UInput v-model="form.codigo" class="w-full" />
            </UFormField>
            <UFormField label="Nombre" required :error="errors.nombre">
              <UInput v-model="form.nombre" class="w-full" />
            </UFormField>
            <UFormField label="Host" required :error="errors.host" class="sm:col-span-2">
              <UInput v-model="form.host" class="w-full" />
            </UFormField>
            <UFormField label="Tipo auth">
              <USelect
                v-model="form.tipo_auth"
                :items="opcionesAuth"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Ambiente">
              <USelect
                v-model="form.ambiente"
                :items="opcionesAmbiente"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Usuario">
              <UInput v-model="form.usuario" class="w-full" />
            </UFormField>
            <UFormField
              label="Password"
              :hint="hasPassword ? 'Dejar vacío para no cambiar' : undefined"
            >
              <UInput
                v-model="form.password"
                type="password"
                autocomplete="new-password"
                :placeholder="hasPassword ? '••••••••' : ''"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Endpoint token" class="sm:col-span-2">
              <UInput v-model="form.endpoint_token" class="w-full" />
            </UFormField>
            <UFormField label="Estado">
              <USelect
                v-model="form.activo"
                :items="opcionesActivo"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
          </div>
        </UPageCard>

        <div class="flex justify-end gap-3">
          <UButton
            type="button"
            variant="outline"
            color="neutral"
            :disabled="saving"
            @click="goBack()"
          >
            Cancelar
          </UButton>
          <UButton type="submit" color="primary" icon="i-lucide-save" :loading="saving">
            Guardar cambios
          </UButton>
        </div>
      </form>
    </template>
  </div>
</template>
