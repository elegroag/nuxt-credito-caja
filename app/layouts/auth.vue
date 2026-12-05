<template>
  <div>
    <SharedHeader />
    <div
      class="relative min-h-dvh bg-background flex justify-center p-4 sm:items-center sm:py-8"
    >
      <!-- Textura SVG sutil (sin asset) -->
      <div
        class="pointer-events-none absolute inset-0 opacity-[0.04] dark:opacity-[0.06]"
        aria-hidden="true"
        style="
          background-image: url(&quot;data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000000' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E&quot;);
        "
      />
      <!-- Contenedor principal responsive -->
      <div
        :class="[
          'relative z-10 w-full space-y-8 lg:space-y-10',
          // Diferentes anchos máximos según la ruta
          $route.path.includes('adviser')
            ? 'max-w-md lg:max-w-lg xl:max-w-xl'
            : $route.path.includes('registro')
              ? 'max-w-4xl lg:max-w-5xl xl:max-w-6xl'
              : 'max-w-md lg:max-w-lg xl:max-w-xl'
        ]"
      >
        <AuthHeader />
        <!-- Card responsive -->
        <slot />
        <!-- Footer con información de Comfaca -->
        <AuthFooter />
      </div>
    </div>
  </div>
</template>
