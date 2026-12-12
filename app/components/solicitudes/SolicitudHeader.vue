<template>
  <div class="space-y-4">
    <!-- Back Navigation -->
    <UButton
      variant="ghost"
      size="sm"
      class="text-muted-foreground hover:text-foreground"
      @click="router.back()"
    >
      <UIcon name="i-lucide-arrow-left" />
      Volver
    </UButton>

    <!-- Header Card -->
    <UCard
      class="overflow-hidden"
      :ui="{
        root: 'border-0 shadow-md',
        body: 'px-6 py-6 sm:px-8 sm:py-8'
      }"
    >
      <div class="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
        <!-- Left: Solicitud Info -->
        <div class="flex-1 min-w-0">
          <!-- Solicitud Number -->
          <div class="flex items-center gap-3 mb-2">
            <div class="flex-none">
              <div class="w-12 h-12 rounded-full bg-primary/10 dark:bg-primary/20 flex items-center justify-center">
                <UIcon name="i-lucide-file-text" class="w-6 h-6 text-primary" />
              </div>
            </div>
            <div class="min-w-0">
              <h1 class="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                {{ numeroSolicitud }}
              </h1>
              <p class="text-sm text-muted-foreground mt-0.5">
                Solicitud de crédito
              </p>
            </div>
          </div>

          <!-- Estado Description -->
          <div
            v-if="estadoDescripcion"
            class="mt-4 rounded-xl border overflow-hidden"
            :style="calloutStyle"
          >
            <div class="flex items-start gap-3 p-4">
              <div
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                :style="calloutIconStyle"
              >
                <UIcon
                  :name="badgeIcon"
                  class="h-4 w-4"
                  :style="{ color: estadoColor || undefined }"
                />
              </div>
              <div class="min-w-0 pt-0.5">
                <p
                  class="text-xs font-semibold uppercase tracking-wide"
                  :style="{ color: estadoColor || undefined }"
                >
                  Estado
                </p>
                <p class="mt-1 text-sm leading-relaxed text-foreground/80">
                  {{ estadoDescripcion }}
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- Right: Status Badge -->
        <div class="flex items-center lg:items-start">
          <UBadge
            v-if="estadoNombre"
            :color="badgeColor"
            size="lg"
            :variant="estadoColor ? 'solid' : 'subtle'"
            class="font-semibold px-4 py-2 border-0"
            :class="estadoColor ? 'text-white' : undefined"
            :style="estadoColor ? { backgroundColor: estadoColor, color: '#fff' } : undefined"
          >
            <UIcon :name="badgeIcon" class="w-4 h-4 mr-2" />
            {{ estadoNombre }}
          </UBadge>
        </div>
      </div>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from "vue-router";

interface Props {
  numeroSolicitud: string
  estadoNombre: string
  estadoColor?: string
  estadoDescripcion?: string
}

const props = withDefaults(defineProps<Props>(), {
  estadoColor: undefined,
  estadoDescripcion: undefined
});

const router = useRouter();

const hexToRgba = (hex: string, alpha: number): string | undefined => {
  const raw = hex.replace("#", "").trim();
  const full
    = raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return undefined;
  const n = Number.parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const calloutStyle = computed(() => {
  if (!props.estadoColor) {
    return {
      backgroundColor: "var(--ui-bg-muted)",
      borderColor: "var(--ui-border)"
    };
  }
  return {
    backgroundColor: hexToRgba(props.estadoColor, 0.12) || undefined,
    borderColor: hexToRgba(props.estadoColor, 0.35) || props.estadoColor
  };
});

const calloutIconStyle = computed(() => {
  if (!props.estadoColor) {
    return { backgroundColor: "var(--ui-bg-elevated)" };
  }
  return {
    backgroundColor: hexToRgba(props.estadoColor, 0.18) || undefined
  };
});

// Fallback Nuxt UI color when no hex style is applied
const badgeColor = computed<"neutral" | "destructive" | "primary" | "muted" | "warning">(() => {
  if (!props.estadoColor) return "neutral";

  const colorMap: Record<string, "neutral" | "destructive" | "primary" | "muted" | "warning"> = {
    "#6B7280": "neutral",
    "#3B82F6": "primary",
    "#F59E0B": "warning",
    "#E89B6B": "warning",
    "#10B981": "primary",
    "#EF4444": "destructive",
    "#8B5CF6": "primary",
    "#F97316": "warning"
  };

  return colorMap[props.estadoColor] || "neutral";
});

const badgeIcon = computed(() => {
  if (!props.estadoColor) return "i-lucide-circle";

  const iconMap: Record<string, string> = {
    "#6B7280": "i-lucide-circle",
    "#3B82F6": "i-lucide-clock",
    "#F59E0B": "i-lucide-hourglass",
    "#E89B6B": "i-lucide-hourglass",
    "#10B981": "i-lucide-check-circle",
    "#EF4444": "i-lucide-x-circle",
    "#8B5CF6": "i-lucide-star",
    "#F97316": "i-lucide-alert-circle"
  };

  return iconMap[props.estadoColor] || "i-lucide-circle";
});
</script>
