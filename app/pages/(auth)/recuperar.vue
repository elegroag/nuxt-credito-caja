<template>
  <div class="w-full max-w-md mx-auto">
    <div class="bg-card rounded-3xl border border-border/50 p-8 sm:p-10">
      <div
        v-if="error"
        class="mb-5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
      >
        {{ error }}
      </div>

      <div
        v-if="successMessage"
        class="mb-5 rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm text-primary"
      >
        {{ successMessage }}
      </div>

      <!-- Paso 1: identificar la cuenta -->
      <form
        v-if="paso === 1"
        class="space-y-5"
        @submit.prevent="solicitarCodigo"
      >
        <div class="space-y-3">
          <label class="text-sm font-medium text-foreground p-2">Tipo de documento</label>
          <div class="relative">
            <UIcon
              name="i-lucide-file-text"
              class="absolute left-4 top-1/2 -translate-y-1/2 z-10 w-4 h-4 text-muted-foreground pointer-events-none"
            />
            <USelectMenu
              v-model="coddoc"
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
              required
            />
          </div>
          <p class="text-xs text-muted-foreground">
            Enviaremos un código de 6 dígitos al correo registrado en tu cuenta.
          </p>
        </div>

        <div class="flex justify-center pt-2">
          <UButton
            type="submit"
            color="primary"
            size="lg"
            class="min-w-40 sm:min-w-48 justify-center"
            :loading="loading"
            :disabled="loading || numeroDocumento.trim().length < 4"
          >
            <template #leading>
              <UIcon
                v-if="!loading"
                name="i-lucide-mail"
                class="w-4 h-4"
              />
            </template>
            {{ loading ? "Enviando…" : "Enviar código" }}
          </UButton>
        </div>
      </form>

      <!-- Paso 2: validar el PIN -->
      <form
        v-else-if="paso === 2"
        class="space-y-6"
        @submit.prevent="validarCodigo"
      >
        <div
          class="flex justify-center gap-2 sm:gap-3"
          role="group"
          aria-label="Código de recuperación"
        >
          <input
            v-for="i in PIN_LENGTH"
            :key="i"
            :ref="(el) => setDigitRef(el as Element | null, i - 1)"
            v-model="digits[i - 1]"
            type="text"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="one-time-code"
            maxlength="1"
            :disabled="loading"
            :aria-label="`Dígito ${i} de ${PIN_LENGTH}`"
            class="h-14 w-11 sm:w-13 rounded-xl border-0 bg-muted/50 text-center text-xl font-semibold text-foreground transition-all focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
            @input="onDigitInput(i - 1, $event)"
            @keydown="onDigitKeydown($event, i - 1)"
            @paste="onPaste"
            @focus="onDigitFocus"
          >
        </div>

        <p class="text-center text-xs text-muted-foreground">
          Puedes pegar el código completo desde tu correo.
        </p>

        <div class="flex gap-3">
          <UButton
            type="button"
            color="neutral"
            variant="soft"
            class="flex-1"
            :disabled="loading"
            @click="limpiarCodigo"
          >
            Limpiar
          </UButton>
          <UButton
            type="submit"
            color="primary"
            class="flex-1"
            :loading="loading"
            :disabled="loading || !isCodeComplete"
          >
            {{ loading ? "Validando…" : "Validar código" }}
          </UButton>
        </div>

        <div class="text-center space-y-2">
          <button
            type="button"
            class="text-sm font-medium text-primary hover:underline disabled:opacity-50 disabled:cursor-not-allowed disabled:no-underline"
            :disabled="loading || countdown > 0"
            @click="reenviarCodigo"
          >
            <span v-if="countdown > 0">Reenviar código en {{ countdown }}s</span>
            <span v-else>Reenviar código</span>
          </button>
          <div>
            <button
              type="button"
              class="text-xs text-muted-foreground hover:text-primary transition-colors"
              @click="volverPaso(1)"
            >
              Cambiar documento
            </button>
          </div>
        </div>
      </form>

      <!-- Paso 3: nueva contraseña -->
      <form
        v-else-if="paso === 3"
        class="space-y-5"
        @submit.prevent="restablecerPassword"
      >
        <div class="space-y-2">
          <label class="text-sm font-medium text-foreground p-2">Nueva contraseña</label>
          <div class="relative">
            <UIcon
              name="i-lucide-lock"
              class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
            />
            <UInput
              v-model="password"
              :type="mostrarPassword ? 'text' : 'password'"
              size="xl"
              placeholder="Mín. 8 caracteres"
              class="w-full pl-11 pr-11 py-3 bg-muted/50 rounded-xl border-0 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all"
              required
              minlength="8"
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

        <div class="space-y-2">
          <label class="text-sm font-medium text-foreground p-2">Confirmar contraseña</label>
          <div class="relative">
            <UIcon
              name="i-lucide-lock"
              class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
            />
            <UInput
              v-model="confirmarPassword"
              :type="mostrarConfirmar ? 'text' : 'password'"
              size="xl"
              placeholder="Repite la contraseña"
              class="w-full pl-11 pr-11 py-3 bg-muted/50 rounded-xl border-0 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all"
              required
              minlength="8"
            />
            <button
              type="button"
              class="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground transition-colors"
              :aria-label="mostrarConfirmar ? 'Ocultar contraseña' : 'Mostrar contraseña'"
              @click="mostrarConfirmar = !mostrarConfirmar"
            >
              <UIcon
                :name="mostrarConfirmar ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                class="w-4 h-4"
              />
            </button>
          </div>
          <p
            v-if="confirmarPassword && password !== confirmarPassword"
            class="text-xs text-destructive"
          >
            Las contraseñas no coinciden.
          </p>
        </div>

        <div class="flex justify-center pt-2">
          <UButton
            type="submit"
            color="primary"
            size="lg"
            class="min-w-40 sm:min-w-48 justify-center"
            :loading="loading"
            :disabled="loading || !isPasswordValid"
          >
            {{ loading ? "Guardando…" : "Cambiar contraseña" }}
          </UButton>
        </div>
      </form>

      <!-- Paso 4: confirmación -->
      <div
        v-else
        class="text-center space-y-6"
      >
        <p class="text-sm text-muted-foreground">
          Inicia sesión con la nueva contraseña.
        </p>
        <UButton
          color="primary"
          size="lg"
          class="min-w-40 sm:min-w-48 justify-center"
          to="/login"
        >
          Ir a iniciar sesión
        </UButton>
      </div>

      <div
        v-if="paso !== 4"
        class="mt-8 text-center"
      >
        <NuxtLink
          to="/login"
          class="text-sm font-medium text-primary hover:underline"
        >
          Volver al inicio de sesión
        </NuxtLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onUnmounted, nextTick } from "vue";
import type { ComponentPublicInstance } from "vue";
import { useRecuperar, PIN_LENGTH } from "~/composables/auth/useRecuperar";
import { useAuthPageHeader } from "~/composables/auth/useAuthPageHeader";
import { getTiposDocumentoOptions } from "~/lib/tipos_documento";

definePageMeta({
  layout: "auth"
});

useHead({
  title: "Recuperar contraseña · Comfaca Créditos"
});

const {
  paso,
  loading,
  error,
  successMessage,
  coddoc,
  numeroDocumento,
  maskedEmail,
  password,
  confirmarPassword,
  digits,
  countdown,
  isCodeComplete,
  isPasswordValid,
  fillDigitsFromString,
  solicitarCodigo,
  validarCodigo,
  restablecerPassword,
  reenviarCodigo,
  volverPaso,
  dispose
} = useRecuperar();

const { setHeader, clearHeader } = useAuthPageHeader();

const tiposDocumento = getTiposDocumentoOptions();
const mostrarPassword = ref(false);
const mostrarConfirmar = ref(false);

const inputRefs = ref<Array<HTMLInputElement | null>>(
  Array.from({ length: PIN_LENGTH }, () => null)
);

const tituloPaso = computed(() => {
  if (paso.value === 1) return "Recuperar contraseña";
  if (paso.value === 2) return "Ingresa el código";
  if (paso.value === 3) return "Nueva contraseña";
  return "¡Listo!";
});

const descripcionPaso = computed(() => {
  if (paso.value === 1) return "Ingresa tu documento para enviarte un código de 6 dígitos.";
  if (paso.value === 2) {
    return maskedEmail.value
      ? `Enviamos un código de ${PIN_LENGTH} dígitos a ${maskedEmail.value}.`
      : `Ingresa el código de ${PIN_LENGTH} dígitos enviado a tu correo.`;
  }
  if (paso.value === 3) return "Define la contraseña con la que iniciarás sesión.";
  return "Tu contraseña fue actualizada correctamente.";
});

const iconoPaso = computed(() => {
  if (paso.value === 1) return "i-lucide-key-round";
  if (paso.value === 2) return "i-lucide-shield-check";
  if (paso.value === 3) return "i-lucide-lock-keyhole";
  return "i-lucide-check-circle";
});

watch(
  [tituloPaso, descripcionPaso, iconoPaso],
  () => {
    setHeader({
      icon: iconoPaso.value,
      title: tituloPaso.value,
      subtitle: descripcionPaso.value
    });
  },
  { immediate: true }
);

const resolveInputEl = (
  el: Element | ComponentPublicInstance | null
): HTMLInputElement | null => {
  if (!el) return null;
  if (el instanceof HTMLInputElement) return el;
  if ("$el" in el && el.$el instanceof HTMLElement) {
    const input = el.$el.querySelector("input");
    if (input instanceof HTMLInputElement) return input;
  }
  return null;
};

const setDigitRef = (el: Element | ComponentPublicInstance | null, index: number): void => {
  inputRefs.value[index] = resolveInputEl(el);
};

const focusIndex = async (index: number): Promise<void> => {
  await nextTick();
  const input = inputRefs.value[index];
  if (!input) return;
  input.focus();
  input.select();
};

const onDigitInput = async (index: number, event: Event): Promise<void> => {
  const target = event.target as HTMLInputElement | null;
  const normalized = (target?.value ?? "").replace(/\D/g, "").slice(-1);
  digits.value[index] = normalized;
  if (target && target.value !== normalized) target.value = normalized;
  if (normalized && index < PIN_LENGTH - 1) {
    await focusIndex(index + 1);
  }
};

const onDigitKeydown = async (event: KeyboardEvent, index: number): Promise<void> => {
  if (event.key === "Backspace") {
    if (digits.value[index]) {
      digits.value[index] = "";
      return;
    }
    if (index > 0) {
      event.preventDefault();
      digits.value[index - 1] = "";
      await focusIndex(index - 1);
    }
    return;
  }
  if (event.key === "ArrowLeft" && index > 0) {
    event.preventDefault();
    await focusIndex(index - 1);
    return;
  }
  if (event.key === "ArrowRight" && index < PIN_LENGTH - 1) {
    event.preventDefault();
    await focusIndex(index + 1);
  }
};

const onPaste = (event: ClipboardEvent): void => {
  event.preventDefault();
  fillDigitsFromString(event.clipboardData?.getData("text") || "");
};

const onDigitFocus = (event: FocusEvent): void => {
  (event.target as HTMLInputElement | null)?.select();
};

const limpiarCodigo = async (): Promise<void> => {
  digits.value = Array.from({ length: PIN_LENGTH }, () => "");
  await focusIndex(0);
};

onUnmounted(() => {
  dispose();
  clearHeader();
});
</script>
