<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useCreateUser } from "~/composables/admin/useCreateUser";
import { useApi } from "~/composables/useApi";

definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

const { loading, errors, form, handleSubmit, goBack } = useCreateUser();
const api = useApi();

const opcionesRoles = ref<{ label: string, value: string }[]>([]);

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

const opcionesTipoDoc = [
  { label: "Cédula de Ciudadanía", value: "CC" },
  { label: "Cédula de Extranjería", value: "CE" },
  { label: "Tarjeta de Identidad", value: "TI" },
  { label: "Pasaporte", value: "PA" }
];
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
            name="i-lucide-user-plus"
            class="w-5 h-5 text-primary"
          />
          Crear Nuevo Usuario
        </h1>
        <p class="text-sm text-muted-foreground">
          Complete el formulario para registrar un nuevo usuario en el sistema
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

    <form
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
            label="Contraseña"
            required
            :error="errors.password"
          >
            <UInput
              v-model="form.password"
              type="password"
              placeholder="Mínimo 8 caracteres"
              icon="i-lucide-lock"
              :color="errors.password ? 'error' : undefined"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="Confirmar Contraseña"
            required
            :error="errors.confirmPassword"
          >
            <UInput
              v-model="form.confirmPassword"
              type="password"
              placeholder="Repita la contraseña"
              icon="i-lucide-lock-keyhole"
              :color="errors.confirmPassword ? 'error' : undefined"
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
            <USelect
              v-model="form.tipo_documento"
              :items="opcionesTipoDoc"
              value-key="value"
              label-key="label"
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

      <div class="flex justify-end gap-3">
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
          icon="i-lucide-user-plus"
          :loading="loading"
          :disabled="loading"
        >
          Crear Usuario
        </UButton>
      </div>
    </form>
  </div>
</template>
