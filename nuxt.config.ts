// https://nuxt.com/docs/api/configuration/nuxt-config
import { config as loadEnv } from "dotenv";
import { dirname, resolve } from "node:path";
import { env } from "node:process";
import { fileURLToPath } from "node:url";

// Credenciales de APIs externas: `.env.proveedores` → BD (`api_proveedor`).
// Se carga aquí para flags opcionales en process.env (simulación, from_name, SFTP_BASE_PATH, …).
const rootDir = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(rootDir, ".env.proveedores"), override: true });

export default defineNuxtConfig({
  modules: [
    "@nuxt/eslint",
    "@nuxt/ui",
    "@nuxt/image",
    "@nuxt/icon",
    "@nuxt/fonts",
    "nuxt-auth-utils",
    "@vee-validate/nuxt"
  ],

  devtools: {
    enabled: true
  },

  app: {
    head: {
      title: "Comfaca Creditos En Línea",
      meta: [
        {
          name: "description",
          content: "Solicita tu crédito online de manera rápida y segura."
        },
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "description",
          content: "Sistema de créditos en línea Caja de Compensación Familiar del Caquetá"
        }
      ]
    }
  },

  css: ["@/assets/css/main.css"],

  ui: {
    theme: {
      colors: [
        "primary",
        "secondary",
        "success",
        "info",
        "warning",
        "error",
        "accent",
        "destructive",
        "muted"
      ]
    }
  },

  icon: {
    clientBundle: {
      // Empaqueta iconos con nombre literal (p. ej. lucide:bell) para evitar fetch en runtime
      scan: true,
      icons: [
        "lucide:bell",
        "lucide:home",
        "lucide:calculator",
        "lucide:shield",
        "lucide:file-signature",
        "lucide:users",
        "lucide:share-2",
        "lucide:list",
        "lucide:bar-chart-3",
        "lucide:building-2",
        "lucide:settings",
        "lucide:file-text",
        "lucide:user",
        "lucide:file-plus"
      ]
    }
  },

  runtimeConfig: {
    public: {
      environment: env.NODE_ENV || "development"
    },
    // La conexión a BD NO se expone en runtimeConfig: la resuelven
    // `lib/prisma.ts` y `prisma.config.ts` leyendo `process.env` directamente
    // (DATABASE_ENV / DATABASE_URL_PRO / DATABASE_URL_DEV).
    storage: {
      documentsPath: resolve(__dirname, env.STORAGE_DOCUMENTS_PATH || "storage/"),
      logs: resolve(__dirname, env.STORAGE_LOGS_PATH || "storage/"),
      uploads: resolve(__dirname, env.STORAGE_UPLOADS_PATH || "storage/")
    },
    // APIs externas (SISU, KIAI, FIRMAPLUS, FLASKPDF, SMTP, SFTP):
    // host/credenciales desde BD `api_proveedor` (sync: pnpm console proveedores:sync).
    // No se exponen aquí; ver `.env.proveedores` solo como fuente del seed.
    backendBaseUrl: env.NUXT_BACKEND_BASE_URL + ":" + env.NUXT_BACKEND_BASE_PORT,
    jwtSecret: env.NUXT_JWT_SECRET || ""
  },
  alias: {
    "@": fileURLToPath(new URL("./app", import.meta.url)),
    "~": fileURLToPath(new URL("./app", import.meta.url)),
    // Prisma 7 genera el cliente en prisma/generated/prisma (ver schema.prisma
    // → generator output). El paquete `@prisma/client` reexporta desde
    // `.prisma/client/*`, ruta que ya no existe: se redirige al cliente real.
    ".prisma/client/index-browser": "./prisma/generated/prisma/browser.ts",
    "@tests": fileURLToPath(new URL("./tests/", import.meta.url)),
    "~~": fileURLToPath(new URL("./", import.meta.url))
  },

  routeRules: {
    "/dash/**": { isr: false }
  },
  devServer: {
    port: Number(process.env.NUXT_PORT) || 3000, // Puerto deseado
    host: process.env.NUXT_HOST || "localhost"
  },

  experimental: {
    serverAppConfig: false
  },

  compatibilityDate: "2025-01-15",

  nitro: {
    preset: "node-server",
    experimental: {
      asyncContext: true
    },
    prerender: {
      routes: [],
      ignore: ["/dashboard", "/dashboard/**", "/admin/**", "/dash/**"],
      crawlLinks: false,
      failOnError: false
    }
  },

  vite: {
    resolve: {
      alias: {
        ".prisma/client/index-browser": "./prisma/generated/prisma/browser.ts",
        "@": fileURLToPath(new URL("./app", import.meta.url)),
        "~": fileURLToPath(new URL("./app", import.meta.url)),
        "~~": fileURLToPath(new URL("./", import.meta.url)),
        "@tests": fileURLToPath(new URL("./tests/", import.meta.url))
      }
    },
    optimizeDeps: {
      include: [
        "@lucide/vue",
        "@heroicons/vue/24/outline",
        "class-variance-authority",
        "clsx",
        "radix-vue",
        "zod"
      ]
    },
    build: {
      sourcemap: env.NODE_ENV == "development",
      modulePreload: {
        polyfill: false
      }
    }
  },
  auth: {
    session: {
      maxAge: 60 * 60 * 8 // 8 horas
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: "never",
        braceStyle: "1tbs"
      }
    }
  },
  veeValidate: {
    // disable or enable auto imports
    autoImports: true,
    // Use different names for components
    componentNames: {
      Form: "VeeForm",
      Field: "VeeField",
      FieldArray: "VeeFieldArray",
      ErrorMessage: "VeeErrorMessage"
    }
  }
});
