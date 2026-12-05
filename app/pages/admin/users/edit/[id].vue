<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useEditUser } from "~/composables/admin/useEditUser";
import { useApi } from "~/composables/useApi";
import { getTiposDocumentoOptions } from "~/lib/tipos_documento";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

const {
  loading,
  error,
  usuario,
  errors,
  form,
  cargarUsuario,
  handleSubmit,
  goBack
} = useEditUser();

const api = useApi();
const opcionesRoles = ref<{ label: string, value: string }[]>([]);

const passwordModalOpen = ref(false);
const draftPassword = ref("");
const draftConfirmPassword = ref("");
const modalErrors = ref<Record<string, string>>({});

const passwordPending = computed(
  () => form.password.length >= 8 && form.password === form.confirmPassword
);

const openPasswordModal = (): void => {
  draftPassword.value = form.password;
  draftConfirmPassword.value = form.confirmPassword;
  modalErrors.value = {};
  passwordModalOpen.value = true;
};

const clearPasswordChange = (): void => {
  form.password = "";
  form.confirmPassword = "";
  draftPassword.value = "";
  draftConfirmPassword.value = "";
  modalErrors.value = {};
};

const confirmPasswordChange = (): void => {
  modalErrors.value = {};

  if (!draftPassword.value) {
    modalErrors.value.password = "La contraseña es requerida";
  } else if (draftPassword.value.length < 8) {
    modalErrors.value.password = "La contraseña debe tener al menos 8 caracteres";
  }

  if (!draftConfirmPassword.value) {
    modalErrors.value.confirmPassword = "La confirmación de contraseña es requerida";
  } else if (draftPassword.value !== draftConfirmPassword.value) {
    modalErrors.value.confirmPassword = "Las contraseñas no coinciden";
  }

  if (Object.keys(modalErrors.value).length > 0) return;

  form.password = draftPassword.value;
  form.confirmPassword = draftConfirmPassword.value;
  passwordModalOpen.value = false;
};

onMounted(async () => {
  try {
    const response = await api.getJson<{
      success: boolean
      data?: Array<{ nombre: string, etiqueta?: string | null }>
    }>("/api/admin/roles", { auth: true });
    if (response.success && Array.isArray(response.data)) {
      opcionesRoles.value = response.data.map(r => ({
        label: r.etiqueta || r.nombre,
        value: r.nombre
      }));
    }
  } catch {
    opcionesRoles.value = [];
  }
});

const opcionesEstado = [
  { label: "Activo", value: false },
  { label: "Inactivo", value: true }
];

const opcionesTipoDoc = getTiposDocumentoOptions();
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-6 sm:py-8 space-y-6">
    <div class="flex items-center gap-4">
      <UButton
        variant="ghost"
        color="neutral"
        icon="i-lucide-arrow-left"
        @click="goBack()"
      />
      <div>
        <h1 class="text-xl font-semibold text-foreground flex items-center gap-2">
          <UIcon
            name="i-lucide-user-pen"
            class="w-5 h-5 text-primary"
          />
          Editar Usuario
        </h1>
        <p class="text-sm text-muted-foreground">
          Modificar información del usuario
          {{ usuario?.nombres }} {{ usuario?.apellidos }}
        </p>
      </div>
    </div>

    <UAlert
      v-if="errors.general"
      color="error"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="errors.general"
    />

    <div
      v-if="loading && !usuario"
      class="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground"
    >
      <UIcon
        name="i-lucide-loader-2"
        class="w-10 h-10 animate-spin text-primary"
      />
      <p class="text-sm">
        Cargando información del usuario...
      </p>
    </div>

    <div
      v-else-if="error && !usuario"
      class="flex flex-col items-center justify-center py-16 gap-3"
    >
      <UIcon
        name="i-lucide-x-circle"
        class="w-10 h-10 text-error"
      />
      <p class="text-error mb-2">
        {{ error }}
      </p>
      <UButton
        variant="outline"
        color="neutral"
        @click="cargarUsuario"
      >
        Reintentar
      </UButton>
    </div>

    <form
      v-else-if="usuario"
      class="space-y-6"
      @submit.prevent="handleSubmit"
    >
      <UPageCard
        title="Información Básica"
        description="Credenciales de acceso y rol del usuario."
        :ui="{ container: 'sm:p-6' }"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <UFormField
            label="Nombre de Usuario"
            required
            :error="errors.username"
          >
            <UInput
              v-model="form.username"
              placeholder="ej: jperez"
              icon="i-lucide-user"
              :color="errors.username ? 'error' : undefined"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Email"
            required
            :error="errors.email"
          >
            <UInput
              v-model="form.email"
              type="email"
              placeholder="correo@ejemplo.com"
              icon="i-lucide-mail"
              :color="errors.email ? 'error' : undefined"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Roles"
            required
            :error="errors.roles"
          >
            <USelectMenu
              v-model="form.roles"
              :items="opcionesRoles"
              value-key="value"
              label-key="label"
              multiple
              placeholder="Seleccione roles..."
              class="w-full"
            />
          </UFormField>

          <UFormField label="Estado">
            <USelect
              v-model="form.disabled"
              :items="opcionesEstado"
              value-key="value"
              label-key="label"
              class="w-full"
            />
          </UFormField>
        </div>
      </UPageCard>

      <UPageCard
        title="Datos Personales"
        description="Información de identificación del usuario."
        :ui="{ container: 'sm:p-6' }"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <UFormField
            label="Nombres"
            required
            :error="errors.nombre"
          >
            <UInput
              v-model="form.nombre"
              placeholder="Nombres del usuario"
              icon="i-lucide-user"
              :color="errors.nombre ? 'error' : undefined"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Apellidos"
            required
            :error="errors.apellido"
          >
            <UInput
              v-model="form.apellido"
              placeholder="Apellidos del usuario"
              icon="i-lucide-user"
              :color="errors.apellido ? 'error' : undefined"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Tipo de Documento">
            <USelectMenu
              v-model="form.tipo_documento"
              :items="opcionesTipoDoc"
              value-key="value"
              label-key="label"
              :search-input="false"
              placeholder="Selecciona el tipo"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Número de Documento"
            :error="errors.numero_documento"
          >
            <UInput
              v-model="form.numero_documento"
              placeholder="Número de documento"
              icon="i-lucide-id-card"
              :color="errors.numero_documento ? 'error' : undefined"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Teléfono"
            :error="errors.phone"
            class="sm:col-span-2"
          >
            <UInput
              v-model="form.phone"
              type="tel"
              placeholder="Ej: 3001234567"
              icon="i-lucide-phone"
              :color="errors.phone ? 'error' : undefined"
              class="w-full"
            />
          </UFormField>
        </div>
      </UPageCard>

      <div class="space-y-2">
        <p
          v-if="errors.password || errors.confirmPassword"
          class="text-right text-sm text-error"
        >
          {{ errors.password || errors.confirmPassword }}
        </p>
        <div class="flex flex-wrap items-center justify-end gap-3">
          <span
            v-if="passwordPending"
            class="inline-flex items-center gap-1.5 text-sm text-success"
          >
            <UIcon
              name="i-lucide-check-circle"
              class="h-4 w-4"
            />
            Nueva contraseña pendiente
          </span>
          <UButton
            v-if="passwordPending"
            type="button"
            color="neutral"
            variant="ghost"
            icon="i-lucide-rotate-ccw"
            :disabled="loading"
            @click="clearPasswordChange"
          >
            Descartar cambio
          </UButton>
          <UButton
            type="button"
            color="primary"
            variant="soft"
            icon="i-lucide-key-round"
            :disabled="loading"
            @click="openPasswordModal"
          >
            {{ passwordPending ? "Modificar cambio" : "Cambiar contraseña" }}
          </UButton>
          <UButton
            type="button"
            variant="outline"
            color="neutral"
            icon="i-lucide-x"
            :disabled="loading"
            @click="goBack()"
          >
            Cancelar
          </UButton>
          <UButton
            type="submit"
            color="primary"
            icon="i-lucide-save"
            :loading="loading"
            :disabled="loading"
          >
            Guardar cambios
          </UButton>
        </div>
      </div>
    </form>

    <UModal
      v-model:open="passwordModalOpen"
      title="Cambiar contraseña"
      description="Define una nueva contraseña. Si no guardas un cambio, se mantiene la actual."
      :ui="{ footer: 'justify-end' }"
    >
      <template #body>
        <div class="space-y-4">
          <UFormField
            label="Nueva contraseña"
            required
            :error="modalErrors.password"
          >
            <UInput
              v-model="draftPassword"
              type="password"
              placeholder="Mínimo 8 caracteres"
              icon="i-lucide-lock"
              :color="modalErrors.password ? 'error' : undefined"
              class="w-full"
              autocomplete="new-password"
            />
          </UFormField>

          <UFormField
            label="Confirmar contraseña"
            required
            :error="modalErrors.confirmPassword"
          >
            <UInput
              v-model="draftConfirmPassword"
              type="password"
              placeholder="Repita la nueva contraseña"
              icon="i-lucide-lock-keyhole"
              :color="modalErrors.confirmPassword ? 'error' : undefined"
              class="w-full"
              autocomplete="new-password"
            />
          </UFormField>
        </div>
      </template>

      <template #footer="{ close }">
        <UButton
          color="neutral"
          variant="outline"
          @click="close()"
        >
          Cancelar
        </UButton>
        <UButton
          color="primary"
          icon="i-lucide-check"
          @click="confirmPasswordChange"
        >
          Guardar contraseña
        </UButton>
      </template>
    </UModal>
  </div>
</template>
