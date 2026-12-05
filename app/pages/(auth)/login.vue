<template>
  <div class="w-full max-w-md mx-auto">
    <div class="bg-card rounded-3xl border border-border/50 p-8 sm:p-10">
      <!-- Form -->
      <form class="space-y-5" @submit.prevent="login">
        <!-- Username mode -->
        <div v-if="loginMode === 'username'" class="space-y-2">
          <label class="text-sm font-medium text-foreground p-2">Usuario</label>
          <div class="relative">
            <UIcon
              name="i-lucide-user"
              class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
            />
            <UInput
              v-model="username"
              type="text"
              size="xl"
              placeholder="Tu nombre de usuario"
              class="w-full pl-11 pr-4 py-3 bg-muted/50 rounded-xl border-0 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all"
              :class="{ 'ring-2 ring-red-500/20': errorMsg }"
              required
            />
          </div>
        </div>

        <!-- Documento mode -->
        <template v-else>
          <div class="space-y-2">
            <label class="text-sm font-medium text-foreground p-2">Tipo de documento</label>
            <div class="relative">
              <UIcon
                name="i-lucide-file-text"
                class="absolute left-4 top-1/2 -translate-y-1/2 z-10 w-4 h-4 text-muted-foreground pointer-events-none"
              />
              <USelectMenu
                v-model="tipoDocumento"
                :items="tiposDocumento"
                value-key="value"
                label-key="label"
                placeholder="Selecciona el tipo"
                :search-input="false"
                size="xl"
                variant="none"
                :ui="{
                  base: 'pl-11 pr-4 py-3 bg-muted/50 rounded-xl border-0 text-foreground text-sm focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all',
                  trailing: 'pe-3'
                }"
                required
                class="w-full"
              />
            </div>
          </div>

          <div class="space-y-2">
            <label class="text-sm font-medium text-foreground p-2">Número de documento</label>
            <div class="relative">
              <UIcon
                name="i-lucide-id-card"
                class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
              />
              <UInput
                v-model="numeroDocumento"
                type="text"
                inputmode="numeric"
                size="xl"
                placeholder="Ej. 12345678"
                class="w-full pl-11 pr-4 py-3 bg-muted/50 rounded-xl border-0 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all"
                :class="{ 'ring-2 ring-red-500/20': errorMsg }"
                required
              />
            </div>
          </div>
        </template>

        <!-- Password -->
        <div class="space-y-2">
          <label class="text-sm font-medium text-foreground p-2">Contraseña</label>
          <div class="relative">
            <UIcon
              name="i-lucide-lock"
              class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
            />
            <UInput
              v-model="password"
              :type="mostrarPassword ? 'text' : 'password'"
              size="xl"
              placeholder="••••••••"
              class="w-full pl-11 pr-11 py-3 bg-muted/50 rounded-xl border-0 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all"
              :class="{ 'ring-2 ring-red-500/20': errorMsg }"
              required
            />
            <button
              type="button"
              class="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground transition-colors"
              :aria-label="mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
              @click="mostrarPassword = !mostrarPassword"
            >
              <UIcon
                :name="mostrarPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                class="w-4 h-4"
              />
            </button>
          </div>
        </div>

        <!-- Recordar credenciales (identificador + contraseña en localStorage) -->
        <div class="flex items-center gap-2 px-1">
          <UCheckbox
            :model-value="rememberMe"
            label="Recordarme"
            @update:model-value="setRememberMe($event === true)"
          />
        </div>

        <!-- Captcha -->
        <div class="flex flex-col items-center gap-2 text-center">
          <label class="text-sm font-medium text-foreground p-2">Código de la imagen</label>
          <div class="flex items-center justify-center gap-3">
            <div
              class="flex h-14 w-[160px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring ring-inset ring-border"
            >
              <img
                v-if="captcha"
                :key="captcha.id"
                :src="captcha.imagen"
                alt="Código captcha"
                class="h-14 w-[160px] object-contain"
              />
              <UIcon
                v-else-if="cargandoCaptcha"
                name="i-lucide-loader-2"
                class="h-5 w-5 animate-spin text-muted-foreground"
              />
              <span v-else class="px-3 text-xs text-muted-foreground">Sin código</span>
            </div>
            <UButton
              type="button"
              color="neutral"
              variant="outline"
              size="sm"
              class="shrink-0"
              :loading="cargandoCaptcha"
              :disabled="cargandoCaptcha"
              @click="cargarCaptcha"
            >
              Otro código
            </UButton>
          </div>
          <div class="relative w-full max-w-[280px]">
            <UIcon
              name="i-lucide-shield-check"
              class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
            />
            <UInput
              v-model="captchaTexto"
              type="text"
              size="xl"
              autocomplete="off"
              placeholder="Escriba el código"
              class="w-full pl-11 pr-4 py-3 bg-muted/50 rounded-xl border-0 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all text-center"
              :class="{ 'ring-2 ring-red-500/20': errorMsg }"
              required
            />
          </div>
          <p class="px-2 text-xs text-muted-foreground">Sin distinguir mayúsculas / minúsculas</p>
        </div>

        <!-- Submit -->
        <div class="flex justify-center pt-2">
          <UButton
            type="submit"
            color="primary"
            size="lg"
            class="min-w-40 sm:min-w-48 justify-center"
            :loading="loading"
            :disabled="!isConnected || !captcha"
          >
            <template #leading>
              <UIcon v-if="!loading" name="i-lucide-arrow-right" class="w-4 h-4" />
            </template>
            {{ loading ? "Ingresando..." : "Ingresar" }}
          </UButton>
        </div>
      </form>

      <!-- Mode toggle -->
      <div class="mt-5 flex justify-center">
        <UButton
          type="button"
          color="neutral"
          variant="ghost"
          size="sm"
          :icon="loginMode === 'username' ? 'i-lucide-id-card' : 'i-lucide-user'"
          @click="setLoginMode(loginMode === 'username' ? 'documento' : 'username')"
        >
          {{ loginMode === "username" ? "Ingresar con documento" : "Ingresar con usuario" }}
        </UButton>
      </div>

      <!-- Links -->
      <div class="mt-8 text-center space-y-3">
        <p class="text-sm text-muted-foreground">
          <NuxtLink to="/recuperar" class="font-medium text-primary hover:underline">
            ¿Olvidaste tu contraseña?
          </NuxtLink>
        </p>
        <p class="text-sm text-muted-foreground">
          ¿No tienes cuenta?
          <NuxtLink to="/registro" class="font-medium text-primary hover:underline">
            Crear cuenta
          </NuxtLink>
        </p>
        <NuxtLink to="/" class="text-xs text-muted-foreground hover:text-primary transition-colors">
          ← Volver al inicio
        </NuxtLink>
      </div>
    </div>

    <!-- Connection Status -->
    <div
      :class="
        cn(
          'mt-4 px-4 py-2 text-xs rounded-full flex items-center justify-center gap-1.5',
          connectionStatusClass
        )
      "
    >
      <UIcon
        :name="
          checkingConnection
            ? 'i-lucide-loader-2'
            : isConnected
              ? 'i-lucide-check-circle'
              : 'i-lucide-alert-triangle'
        "
        class="w-3.5 h-3.5"
        :class="{ 'animate-spin': checkingConnection }"
      />
      <span>{{ connectionMessage }}</span>
    </div>
    <UModal
      v-model:open="isModalOpen"
      title="Error de inicio de sesión"
      :description="errorMsg"
      :close="{
        color: 'destructive',
        variant: 'outline',
        class: 'rounded-full'
      }"
    >
      <template #body>
        <div class="text-center">
          <UIcon name="i-lucide-alert-triangle" class="w-12 h-12 text-red-500 mx-auto mb-4" />
          <p class="text-sm text-muted-foreground">
            Por favor, verifica tus credenciales e intenta nuevamente.
          </p>
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from "#imports";
import { useLogin } from "~/composables/auth/useLogin";
import { useHealthCheck } from "~/composables/useHealthCheck";
import { getTiposDocumentoOptions } from "~/lib/tipos_documento";
import { cn } from "@/lib/utils";

definePageMeta({
  layout: "auth"
});

const {
  loginMode,
  setLoginMode,
  username,
  tipoDocumento,
  numeroDocumento,
  password,
  rememberMe,
  setRememberMe,
  loadRememberedLogin,
  captcha,
  captchaTexto,
  cargandoCaptcha,
  cargarCaptcha,
  disposeCaptcha,
  loading,
  errorMsg,
  login,
  checkAuthAndRedirect
} = useLogin();

const {
  isConnected,
  checkingConnection,
  connectionMessage,
  connectionStatusClass,
  checkConnection
} = useHealthCheck();

const isModalOpen = ref(false);
const mostrarPassword = ref(false);
const tiposDocumento = getTiposDocumentoOptions();

watch(errorMsg, (newVal) => {
  if (newVal) {
    isModalOpen.value = true;
  }
});

onMounted(async () => {
  loadRememberedLogin();
  await checkConnection();
  await checkAuthAndRedirect();
  await cargarCaptcha();
});

onUnmounted(() => {
  disposeCaptcha();
});
</script>
