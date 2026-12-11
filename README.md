# Comfaca Créditos en Línea

Sistema de gestión de créditos en línea desarrollado para la **Caja de Compensación Familiar del Caquetá (Comfaca)**. Plataforma web que permite a los afiliados solicitar créditos de manera digital, con seguimiento en tiempo real y firma electrónica integrada.

## 🎯 Contexto del Proyecto

Este proyecto moderniza el proceso de solicitud y aprobación de créditos para empleados afiliados a Comfaca. Reemplaza los procesos manuales tradicionales por una experiencia digital completa que incluye:

- **Solicitud de créditos** en línea con carga de documentos
- **Firma digital** de documentos contractual
- **Panel administrativo** para gestión de solicitudes
- **Integración con sistemas externos** (SISU, servicios de firma)

## 🛠️ Tecnologías

### Core

| Tecnología                                    | Versión | Descripción                 |
| --------------------------------------------- | ------- | --------------------------- |
| [Nuxt](https://nuxt.com/)                     | ^4.4.2  | Framework full-stack Vue 3  |
| [Vue](https://vuejs.org/)                     | ^3.5.33 | Framework UI progresivo     |
| [TypeScript](https://www.typescriptlang.org/) | ^6.0.3  | Tipado estático             |
| [Tailwind CSS](https://tailwindcss.com/)      | ^4.2.4  | Framework CSS utility-first |

### UI/UX

| Tecnología                              | Versión | Descripción              |
| --------------------------------------- | ------- | ------------------------ |
| [Nuxt UI](https://ui.nuxt.com/)         | ^4.7.0  | Componentes UI para Nuxt |
| [Lucide Icons](https://lucide.dev/)     | ^1.0.0  | Biblioteca de iconos     |
| [Heroicons](https://heroicons.com/)     | ^2.2.0  | Iconos SVG de Tailwind   |
| [Radix Vue](https://www.radix-vue.com/) | ^1.9.17 | Primitivos UI accesibles |

### Backend & Base de Datos

| Tecnología                                                                         | Versión   | Descripción             |
| ---------------------------------------------------------------------------------- | --------- | ----------------------- |
| [Prisma](https://www.prisma.io/)                                                   | ^7.8.0    | ORM para base de datos  |
| [MariaDB Adapter](https://www.prisma.io/docs/concepts/database-connectors/mariadb) | ^7.8.0    | Conector MariaDB/MySQL  |
| [Nitro](https://nitro.unjs.io/)                                                    | Integrado | Engine de servidor Nuxt |
| [Zod](https://zod.dev/)                                                            | ^4.3.6    | Validación de esquemas  |

### Autenticación & Seguridad

| Tecnología                                                   | Versión | Descripción                 |
| ------------------------------------------------------------ | ------- | --------------------------- |
| [nuxt-auth-utils](https://github.com/atinux/nuxt-auth-utils) | ^0.5.29 | Utilidades de autenticación |
| [jose](https://github.com/panva/jose)                        | ^6.2.2  | Implementación JWT          |
| [bcryptjs](https://github.com/dcodeIO/bcrypt.js)             | ^3.0.3  | Hash de contraseñas         |

### Integraciones Externas

- **API SISU**: Sistema de información de usuarios
- **API Firma Digital**: Servicio de firma electrónica de documentos
- **API FlaskPDF**: Generación de documentos PDF

## 📋 Casos de Uso

### Para Afiliados (Front-office)

1. **Registro y Autenticación**
   - Login con credenciales empresariales
   - Recuperación de contraseña
   - Gestión de perfil de usuario

2. **Solicitud de Crédito**
   - Selección de línea de crédito
   - Carga de documentos requeridos
   - Visualización de estado de solicitud
   - Descarga de documentos firmados

3. **Firma Digital**
   - Visualización de documentos contractuales
   - Firma electrónica con OTP
   - Descarga de comprobantes

### Para Administradores (Back-office)

1. **Dashboard Administrativo**
   - Estadísticas de solicitudes por estado
   - Gráficos de convenios activos
   - Monitor de actividad reciente
   - Distribución de usuarios por rol

2. **Gestión de Solicitudes**
   - Listado con filtros avanzados
   - Cambio de estados (postulado → aprobado/rechazado)
   - Revisión de documentos adjuntos
   - Descarga de documentos individuales o masivos

3. **Monitoreo de Firmas**
   - Vista en tiempo real de firmas pendientes
   - Estadísticas de completitud
   - Reenvío de notificaciones

## 🚀 Implementación

### Requisitos Previos

- **Node.js** >= 20.x
- **pnpm** >= 10.x (gestor de paquetes)
- **MariaDB** >= 10.6 o **MySQL** >= 8.0
- Variables de entorno configuradas

### Instalación

```bash
# 1. Clonar el repositorio
git clone <repositorio>
cd nuxt-creditos

# 2. Instalar dependencias
pnpm install

# 3. Configurar variables de entorno
cp .env.template .env
# Editar .env con tus configuraciones

# 4. Generar cliente Prisma
pnpm db:generate

# 5. Ejecutar migraciones
pnpm db:migrate

# 6. Iniciar servidor de desarrollo
pnpm dev
```

### Configuración de Variables de Entorno

```env
# Base de datos
DATABASE_URL="mysql://user:password@localhost:3306/comfaca_creditos"

# Servidor
NUXT_PORT=3000
NUXT_HOST=localhost
NUXT_JWT_SECRET="tu-secreto-jwt"

# APIs Externas
API_SISU_URL_DEV="http://localhost:5001"
API_SISU_URL_PRO="http://localhost:5000"
API_SISU_CLIENT_ID="client-id"
API_SISU_PASSWORD="password"

API_FIRMA_URL_DEV=""
API_FIRMA_URL_PRO=""
API_FIRMA_BASIC_USER=""
API_FIRMA_BASIC_PASSWORD=""

API_FLASKPDF_URL=""
API_FLASKPDF_USER=""
API_FLASKPDF_PASSWORD=""
```

### Scripts Disponibles

| Comando                 | Descripción                           |
| ----------------------- | ------------------------------------- |
| `pnpm dev`              | Servidor de desarrollo con hot-reload |
| `pnpm build`            | Compilación para producción           |
| `pnpm preview`          | Previsualizar build de producción     |
| `pnpm lint`             | Ejecutar ESLint                       |
| `pnpm typecheck`        | Verificación de tipos TypeScript      |
| `pnpm db:generate`      | Generar cliente Prisma                |
| `pnpm db:migrate`       | Ejecutar migraciones pendientes (dev) |
| `pnpm db:migrate:deploy` | Aplicar migraciones (producción, no interactivo) |
| `pnpm db:push`          | Sincronizar esquema con base de datos |
| `pnpm db:seed`          | Seed completo de desarrollo/demo      |
| `pnpm db:seed:prod`     | Seed de producción (param + usuarios) |
| `pnpm console`          | CLI de proyecto (listar / ejecutar comandos) |
| `pnpm console <cmd>`    | Ejecutar un comando (`db:seed`, `deploy:seed`, …) |
| `pnpm console deploy:seed --force` | Migraciones + truncate + seed param/producción (destructivo) |
| `pnpm test`             | Ejecutar pruebas (modo watch)         |
| `pnpm test:unit`        | Pruebas unitarias                     |
| `pnpm test:integration` | Pruebas de integración                |
| `pnpm test:e2e`         | Pruebas E2E con Playwright            |

> **Console CLI:** equivalente a Artisan (`php artisan`) para este stack. Documentación: [`docs/console.md`](docs/console.md).

### Testing

El proyecto cuenta con una suite de testing integrada usando **Vitest** + **MSW** (Mock Service Worker) para pruebas de integración y **Playwright** para pruebas E2E.

#### Estructura de Tests

```
tests/
├── integration/
│   └── api/
│       ├── auth/
│       │   ├── auth-login.spec.ts
│       │   └── auth-register.spec.ts
│       ├── admin/convenios/
│       │   ├── convenios.index.get.spec.ts
│       │   ├── convenios.id.get.spec.ts
│       │   ├── convenios.create.post.spec.ts
│       │   └── convenios.id.put.spec.ts
│       └── solicitudes/
│           ├── generar-pdf.spec.ts
│           └── guardar-solicitud.spec.ts
├── unit/           # Pruebas unitarias
└── e2e/            # Pruebas de extremo a extremo
```

#### Pruebas de Integración API

| Endpoint                                  | Tests | Descripción                                |
| ----------------------------------------- | ----- | ------------------------------------------ |
| `POST /api/solicitudes/:id/generar-pdf`   | 8     | Generación de PDF con mock de Flask PDF    |
| `POST /api/solicitudes/guardar-solicitud` | 15    | Creación de solicitudes con validación Zod |
| `POST /api/auth/register`                 | 14    | Registro de usuarios con mock de email     |
| `GET /api/admin/convenios/:id`            | 6     | Consulta de convenios con autenticación    |

#### Ejecutar Tests

```bash
# Todos los tests
pnpm test

# Solo integración (runs en puerto 4000)
pnpm vitest run tests/integration/

# Tests específicos de solicitudes
pnpm vitest run tests/integration/api/solicitudes/

# Cobertura de código
pnpm test:coverage
```

> **Nota:** Las pruebas de integración usan MSW para mockear APIs externas (Flask PDF, servicios de email) y requieren que el servidor Nuxt esté corriendo en puerto 4000.

### Estructura del Proyecto

```
nuxt-creditos/
├── app/                    # Código fuente de la aplicación
│   ├── components/         # Componentes Vue reutilizables
│   │   ├── admin/          # Componentes de panel admin
│   │   ├── dashboard/      # Componentes de dashboard
│   │   ├── notifications/  # Sistema de notificaciones
│   │   └── ui/             # Componentes UI base
│   ├── composables/        # Composables Vue (lógica reutilizable)
│   │   └── admin/          # Composables específicos de admin
│   ├── layouts/            # Layouts de la aplicación
│   ├── middleware/         # Middleware de autenticación
│   ├── pages/              # Rutas de la aplicación
│   │   ├── admin/          # Rutas de administración
│   │   ├── auth/           # Rutas de autenticación
│   │   └── dash/           # Dashboard de usuario
│   └── assets/             # Recursos estáticos (CSS, imágenes)
├── server/                 # API y lógica del servidor
│   ├── api/                # Endpoints de la API
│   │   ├── auth/           # Rutas de autenticación
│   │   ├── admin/          # Rutas administrativas
│   │   └── solicitudes/    # Rutas de solicitudes de crédito
│   ├── middleware/         # Middleware del servidor
│   ├── services/           # Servicios de negocio
│   │   ├── admin/          # Servicios administrativos
│   │   └── storage/        # Servicios de almacenamiento
│   └── utils/              # Utilidades del servidor
├── tests/                  # Suite de testing
│   ├── setup/              # Configuración de entorno
│   │   ├── global.ts       # Setup global de Vitest
│   │   ├── integration.ts  # Setup para integración
│   │   └── msw.ts          # Configuración de MSW
│   ├── integration/        # Pruebas de integración
│   │   └── api/
│   └── unit/               # Pruebas unitarias
├── shared/                 # Código compartido
│   └── types/              # Definiciones de tipos TypeScript
├── prisma/                 # Esquema y migraciones de Prisma
├── console/                # CLI de proyecto (`pnpm console`)
│   └── commands/           # Comandos autodescubiertos
├── docs/                   # Documentación interna
└── public/                 # Archivos públicos estáticos
```

## 🔐 Seguridad

- **Autenticación JWT**: Sesiones de 8 horas con renovación automática
- **Hash de contraseñas**: bcrypt con salt rounds seguro
- **Validación de entrada**: Zod para todos los endpoints
- **CORS configurado**: Orígenes permitidos explícitamente
- **Headers de seguridad**: Implementados via Nitro

## 📝 Licencia

[MIT](LICENSE) - Caja de Compensación Familiar del Caquetá

---

**Desarrollado con ❤️ para Comfaca**

```bash
curl -X 'POST' \
  'https://comfacaenlinea.com.co:9000/api/creditos/datos-generales' \
  -H 'accept: application/json'
```

### Migraciones

La migración se aplicó con este comando, desde la carpeta `www`:

```bash
pnpm exec prisma db execute --file prisma/migrations/20260929180000_procesos_firma_documentos/migration.sql
```

`prisma db execute` ejecuta el SQL del archivo tal cual contra la base que indica `prisma.config.ts`. Con tu `.env` actual (`DATABASE_ENV=pro`), esa base es `172.168.0.15/nuxt_creditos`. El comando no revisa ni modifica el historial `_prisma_migrations`, y por eso no choca con el desalineamiento que hace que `migrate dev` proponga el reset.

Después se regeneró el cliente de Prisma para que el código reconociera las columnas nuevas:

```bash
pnpm exec prisma generate
```

Es lo mismo que `pnpm db:generate`.
