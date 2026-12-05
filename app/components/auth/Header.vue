<template>
  <div class="text-center mb-8">
    <!-- Logo Icon -->
    <div
      class="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-4"
    >
      <UIcon
        :name="icon"
        class="w-8 h-8 text-primary"
      />
    </div>
    <!-- Title -->
    <h1 class="text-2xl font-bold text-foreground">
      {{ title }}
    </h1>
    <p
      v-if="subtitle"
      class="text-sm text-muted-foreground mt-1"
    >
      {{ subtitle }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useAuthPageHeader } from "~/composables/auth/useAuthPageHeader";

const route = useRoute();
const { header } = useAuthPageHeader();

const fallback = computed(() => {
  if (route.path.includes("adviser")) {
    return {
      icon: "i-lucide-briefcase",
      title: "Portal de Asesores",
      subtitle: "Acceso exclusivo para asesores SISU"
    };
  }
  if (route.path.includes("registro")) {
    return {
      icon: "i-lucide-user-plus",
      title: "Crear cuenta",
      subtitle: "Completa los pasos para registrarte"
    };
  }
  if (route.path.includes("recuperar")) {
    return {
      icon: "i-lucide-key-round",
      title: "Recuperar contraseña",
      subtitle: "Ingresa tu documento para enviarte un código de 6 dígitos."
    };
  }
  if (route.path.includes("verify")) {
    return {
      icon: "i-lucide-shield-check",
      title: "Verificar identidad",
      subtitle: "Ingresa el código enviado a tu correo."
    };
  }
  return {
    icon: "i-lucide-user",
    title: "Bienvenido",
    subtitle: "Ingresa tus credenciales para continuar"
  };
});

const icon = computed(() => header.value?.icon || fallback.value.icon);
const title = computed(() => header.value?.title || fallback.value.title);
const subtitle = computed(() => header.value?.subtitle ?? fallback.value.subtitle);
</script>
