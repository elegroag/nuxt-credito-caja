<template>
  <!-- Sidebar Desktop -->
  <aside :class="sidebarDesktopClasses">
    <div class="flex h-16 items-center gap-3 border-b border-sidebar-border px-6">
      <div
        class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground font-bold text-sm"
      >
        CC
      </div>
      <span
        v-if="!sidebarCollapsed"
        class="min-w-0 truncate whitespace-nowrap text-base font-semibold text-sidebar-foreground"
        >Comfaca Crédito</span
      >
    </div>

    <nav class="sidebar-nav-scroll flex-1 overflow-y-auto px-3 py-4">
      <template v-for="(group, sectionName) in groupedNavItems" :key="sectionName">
        <button
          v-if="isSectionCollapsible(sectionName) && !sidebarCollapsed && group.length > 0"
          type="button"
          class="mb-2 mt-2 flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent/40 hover:text-sidebar-foreground"
          :aria-expanded="isSectionOpen(sectionName, group)"
          @click="toggleSection(sectionName, group)"
        >
          <span>{{ sectionName }}</span>
          <UIcon
            name="i-lucide-chevron-down"
            class="h-3.5 w-3.5 shrink-0 transition-transform duration-200"
            :class="{ '-rotate-90': !isSectionOpen(sectionName, group) }"
          />
        </button>
        <div
          v-else-if="!sidebarCollapsed && group.length > 0"
          class="mb-2 mt-2 px-3 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/60"
        >
          {{ sectionName }}
        </div>

        <div
          v-show="sidebarCollapsed || isSectionOpen(sectionName, group)"
          class="space-y-1"
        >
          <NuxtLink
            v-for="item in group"
            :key="item.to"
            :to="item.to"
            :class="getMenuItemClasses(item.to)"
            :title="sidebarCollapsed ? item.label : undefined"
          >
            <UIcon
              :name="item.icon"
              class="h-5 w-5 shrink-0"
            />
            <span v-show="!sidebarCollapsed">{{ item.label }}</span>
          </NuxtLink>
        </div>
      </template>
    </nav>

    <div class="border-t border-sidebar-border p-4">
      <div class="flex items-center gap-3 rounded-lg bg-sidebar-accent/50 px-3 py-2.5">
        <div
          class="flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground font-semibold text-sm"
        >
          {{ _abbr(session.user?.username || "Usuario") }}
        </div>
        <div v-show="!sidebarCollapsed" class="min-w-0 flex-1">
          <div class="truncate text-sm font-medium text-sidebar-foreground">
            {{ session.user?.username || "Usuario" }}
          </div>
          <div class="truncate text-xs text-sidebar-foreground/60">
            {{ getPrimaryRoleDisplay }}
          </div>
        </div>
      </div>
    </div>
  </aside>

  <!-- Mobile Sidebar Overlay -->
  <div
    v-if="sidebarOpen"
    class="fixed inset-0 z-40 bg-black/50 lg:hidden"
    @click="sidebarOpen = false"
  />

  <!-- Mobile Sidebar -->
  <aside :class="sidebarMobileClasses">
    <div class="flex h-16 items-center justify-between border-b border-sidebar-border px-6">
      <div class="flex min-w-0 items-center gap-3">
        <div
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground font-bold text-sm"
        >
          CC
        </div>
        <span class="min-w-0 truncate whitespace-nowrap text-base font-semibold text-sidebar-foreground"
          >Comfaca Crédito</span
        >
      </div>
      <UButton
        variant="ghost"
        size="md"
        class="text-sidebar-foreground"
        @click="sidebarOpen = false"
      >
        <X class="h-5 w-5" />
      </UButton>
    </div>

    <nav class="sidebar-nav-scroll overflow-y-auto px-3 py-4">
      <template v-for="(group, sectionName) in groupedNavItems" :key="sectionName">
        <button
          v-if="isSectionCollapsible(sectionName) && group.length > 0"
          type="button"
          class="mb-2 mt-2 flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent/40 hover:text-sidebar-foreground"
          :aria-expanded="isSectionOpen(sectionName, group)"
          @click="toggleSection(sectionName, group)"
        >
          <span>{{ sectionName }}</span>
          <UIcon
            name="i-lucide-chevron-down"
            class="h-3.5 w-3.5 shrink-0 transition-transform duration-200"
            :class="{ '-rotate-90': !isSectionOpen(sectionName, group) }"
          />
        </button>
        <div
          v-else-if="group.length > 0"
          class="mb-2 mt-2 px-3 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/60"
        >
          {{ sectionName }}
        </div>

        <div
          v-show="isSectionOpen(sectionName, group)"
          class="space-y-1"
        >
          <NuxtLink
            v-for="item in group"
            :key="item.to"
            :to="item.to"
            :class="getMobileMenuItemClasses(item.to)"
            @click="sidebarOpen = false"
          >
            <UIcon
              :name="item.icon"
              class="h-5 w-5"
            />
            {{ item.label }}
          </NuxtLink>
        </div>
      </template>
    </nav>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { X } from "@lucide/vue";
import { cn } from "@/lib/utils";
import type { NavItem } from "#shared/types/layout";

import { useDashboardLayout } from "~/composables/layout/useDashboardLayout";
import { usePermissions } from "~/composables/usePermissions";

const COLLAPSIBLE_SECTIONS = new Set(["GENERAL", "ADMINISTRACIÓN", "PARAMETRIZACIÓN"]);

const route = useRoute();

const { session, sidebarOpen, sidebarCollapsed, groupedNavItems, isActive, _abbr } =
  useDashboardLayout();

const { getPrimaryRoleDisplay } = usePermissions();

/** true = sección expandida (solo colapsables). GENERAL abierta por defecto. */
const expandedSections = ref<Record<string, boolean>>({ GENERAL: true });

const isSectionCollapsible = (sectionName: string | number): boolean => {
  return COLLAPSIBLE_SECTIONS.has(String(sectionName));
};

const sectionHasActiveItem = (group: NavItem[]): boolean => {
  return group.some(item => isActive(item.to));
};

const isSectionOpen = (sectionName: string | number, _group: NavItem[]): boolean => {
  const name = String(sectionName);
  if (!isSectionCollapsible(name)) return true;
  return expandedSections.value[name] === true;
};

const toggleSection = (sectionName: string | number, _group: NavItem[]): void => {
  const name = String(sectionName);
  if (!isSectionCollapsible(name)) return;
  expandedSections.value[name] = !expandedSections.value[name];
};

/** Al navegar a un ítem del grupo, abre la sección (el usuario puede volver a colapsarla). */
watch(
  () => route.path,
  () => {
    for (const [sectionName, group] of Object.entries(groupedNavItems.value)) {
      if (!isSectionCollapsible(sectionName)) continue;
      if (sectionHasActiveItem(group)) {
        expandedSections.value[sectionName] = true;
      }
    }
  },
  { immediate: true }
);

const sidebarDesktopClasses = computed(() => {
  const baseClasses =
    "hidden h-screen flex-col border-r border-sidebar-border bg-sidebar transition-all duration-300 lg:flex shrink-0";
  const widthClass = sidebarCollapsed.value ? "w-16" : "w-64";
  return cn(baseClasses, widthClass);
});

const sidebarMobileClasses = computed(() => {
  const baseClasses =
    "fixed inset-y-0 left-0 z-50 w-64 h-screen transform border-r border-sidebar-border bg-sidebar transition-transform duration-300 lg:hidden";
  const transformClass = sidebarOpen.value ? "translate-x-0" : "-translate-x-full";
  return cn(baseClasses, transformClass);
});

const getMenuItemClasses = (href: string) => {
  const baseClasses =
    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors";
  const activeClasses = isActive(href)
    ? "bg-sidebar-primary text-sidebar-primary-foreground"
    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
  const collapsedClass = sidebarCollapsed.value ? "justify-center" : "";

  return cn(baseClasses, activeClasses, collapsedClass);
};

const getMobileMenuItemClasses = (href: string) => {
  const baseClasses =
    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors";
  const activeClasses = isActive(href)
    ? "bg-sidebar-primary text-sidebar-primary-foreground"
    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";

  return cn(baseClasses, activeClasses);
};
</script>

<style scoped>
.sidebar-nav-scroll {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in oklch, var(--sidebar-foreground) 35%, transparent) transparent;
}

.sidebar-nav-scroll::-webkit-scrollbar {
  width: 4px;
}

.sidebar-nav-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.sidebar-nav-scroll::-webkit-scrollbar-thumb {
  background-color: color-mix(in oklch, var(--sidebar-foreground) 35%, transparent);
  border-radius: 9999px;
}

.sidebar-nav-scroll::-webkit-scrollbar-thumb:hover {
  background-color: color-mix(in oklch, var(--sidebar-foreground) 55%, transparent);
}
</style>
