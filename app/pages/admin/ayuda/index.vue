<script setup lang="ts">
definePageMeta({
  layout: "dashboard",
  middleware: ["auth"]
});

useSeoMeta({
  title: "Manual de uso — Administración | Comfaca Crédito",
  description:
    "Guía operativa para administradores y asesores: revisión de solicitudes, aprobación, gestión de firmantes y anexos, firma digital KIAI, convenios y parametrización."
});

const { isAdministrator, isAdviser } = usePermissions();
const { ready } = useSession();
await ready;
if (!isAdministrator.value && !isAdviser.value) {
  await navigateTo("/dash");
}

interface ManualSection {
  id: string;
  numero: string;
  titulo: string;
}

const secciones: ManualSection[] = [
  { id: "introduccion", numero: "01", titulo: "Introducción" },
  { id: "acceso-roles", numero: "02", titulo: "Acceso y roles" },
  { id: "panel-inicio", numero: "03", titulo: "Panel de inicio" },
  { id: "flujo-operativo", numero: "04", titulo: "Flujo extremo a extremo" },
  { id: "solicitudes", numero: "05", titulo: "Solicitudes" },
  { id: "aprobacion-decision", numero: "06", titulo: "Aprobación, rechazo y desestimación" },
  { id: "firmantes-anexos", numero: "07", titulo: "Firmantes y anexos" },
  { id: "gestion-firmas", numero: "08", titulo: "Gestión de firmas (KIAI)" },
  { id: "convenios", numero: "09", titulo: "Convenios" },
  { id: "usuarios-rbac", numero: "10", titulo: "Usuarios y RBAC" },
  { id: "cms-configuraciones", numero: "11", titulo: "CMS, carrusel y configuraciones" },
  { id: "preguntas-frecuentes", numero: "12", titulo: "Preguntas frecuentes" }
];

const flujoOperativo = [
  { paso: "1", titulo: "Cola de solicitudes", detalle: "Revisar solicitudes en estado Enviado para validación" },
  { paso: "2", titulo: "Revisión y detalle", detalle: "Verificar datos, documentos y soporte del afiliado" },
  { paso: "3", titulo: "Decisión", detalle: "Aprobar, rechazar o desestimar con notificación" },
  { paso: "4", titulo: "Firmantes y anexos", detalle: "Confirmar correos y cargar pagarés/cartas" },
  { paso: "5", titulo: "Iniciar KIAI", detalle: "Enviar invitaciones de firma digital" },
  { paso: "6", titulo: "Firmado / seguimiento", detalle: "Monitorear hasta completar todas las firmas" }
];

const estadosFaseAdmin = [
  {
    estado: "Enviado para validación",
    color: "warning" as const,
    descripcion: "Solicitud radicada por el trabajador; lista para revisión en /admin/solicitudes."
  },
  {
    estado: "Aprobada",
    color: "success" as const,
    descripcion: "El asesor aprobó el crédito. Habilita la preparación de anexos e inicio de firma KIAI."
  },
  {
    estado: "Pendiente de firmado",
    color: "primary" as const,
    descripcion: "Proceso KIAI activo. Los firmantes (titular y codeudores) están pendientes de firmar por correo."
  },
  {
    estado: "Firmado",
    color: "success" as const,
    descripcion: "Todos los firmantes completaron el proceso en KIAI. Solicitud lista para originación."
  },
  {
    estado: "Rechazada",
    color: "error" as const,
    descripcion: "Crédito rechazado por validación o porque un firmante declinó la firma en KIAI."
  },
  {
    estado: "Desestimada",
    color: "neutral" as const,
    descripcion: "Trámite cerrado por falta de requisitos o documentación incompleta."
  }
];

const faqItems = [
  {
    label: "No me aparece un módulo en el menú lateral",
    content:
      "El menú se filtra según tu rol y permisos en base de datos. El rol Asesor (adviser) solo ve los módulos operativos (Solicitudes, Gestión firmas, Convenios y Manual de uso). Si necesitas acceso adicional, un Administrador debe ajustar los permisos en Parametrización → Roles o Módulos."
  },
  {
    label: "Al entrar a una ruta de administración me redirige al inicio o muestra acceso denegado",
    content:
      "Ocurre cuando tu rol no tiene el permiso asociado a esa sección (por ejemplo, Usuarios, Reportes, CMS o Configuraciones son exclusivos de Administrador). Verifica con el administrador del sistema si requieres permisos adicionales."
  },
  {
    label: "No puedo iniciar el proceso de firma en KIAI",
    content:
      "Confirma los 4 prerrequisitos: (1) la solicitud debe estar en estado Aprobada, (2) debe existir el PDF generado de la solicitud, (3) al menos un firmante debe tener correo electrónico válido, y (4) no debe existir ya un proceso KIAI activo o completado para esa misma solicitud."
  },
  {
    label: "Una firma quedó atascada o el afiliado escribió mal su correo",
    content:
      "Ingresa a Gestión firmas → detalle de la solicitud, cancela el proceso de firma activo (la solicitud volverá a estado Aprobada), corrige el correo del firmante si hace falta y vuelve a iniciar el firmado para enviar una nueva invitación."
  },
  {
    label: "El afiliado subió documentos ilegibles o incompletos",
    content:
      "Desde el detalle de la solicitud puedes revisar los soportes adjuntos y registrar una observación o decisión en la pantalla de Acciones, notificando al trabajador para que corrija o radique nuevamente según el procedimiento interno."
  }
];
</script>

<template>
  <div class="space-y-8 pb-12">
    <!-- Encabezado -->
    <div class="rounded-xl border border-default bg-card p-6 sm:p-8">
      <div class="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary mb-2">
        <UIcon
          name="i-lucide-shield-check"
          class="w-4 h-4"
        />
        <span>Guía operativa interna · Administrador y Asesor</span>
      </div>
      <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
        Manual de uso — Administración
      </h1>
      <p class="mt-3 text-sm sm:text-base text-muted-foreground max-w-3xl leading-relaxed">
        Documentación operativa para gestionar solicitudes de crédito, ejecutar aprobaciones, administrar firmantes y anexos (pagarés y cartas), monitorear firmas digitales en KIAI y parametrizar el portal de Comfaca Crédito.
      </p>
      <div class="mt-5 flex flex-wrap gap-3">
        <UButton
          to="/admin/solicitudes"
          color="primary"
          size="sm"
          icon="i-lucide-list"
          label="Ir a Solicitudes"
        />
        <UButton
          to="/admin/firmas"
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-share-2"
          label="Ir a Gestión firmas"
        />
      </div>
    </div>

    <!-- Índice + Contenido -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <!-- Índice lateral -->
      <aside class="lg:col-span-3">
        <nav
          aria-label="Índice del manual de administración"
          class="lg:sticky lg:top-20 rounded-xl border border-default bg-card p-4"
        >
          <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 px-2">
            Contenido
          </p>
          <ul class="space-y-1">
            <li
              v-for="sec in secciones"
              :key="sec.id"
            >
              <a
                :href="`#${sec.id}`"
                class="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
              >
                <span class="text-xs font-mono text-primary/80">{{ sec.numero }}</span>
                <span class="truncate">{{ sec.titulo }}</span>
              </a>
            </li>
          </ul>
        </nav>
      </aside>

      <!-- Secciones -->
      <div class="lg:col-span-9 space-y-12">
        <!-- 01 Introducción -->
        <section
          id="introduccion"
          class="scroll-mt-20 space-y-3"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">01</span>
            <h2 class="text-xl font-bold text-foreground">
              Introducción
            </h2>
          </div>
          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed">
            Este manual está dirigido a los usuarios internos con rol <strong class="text-foreground">Administrador</strong> o <strong class="text-foreground">Asesor</strong>. Cubre todo el ciclo posterior a la radicación del trabajador: revisión documental, decisión crediticia, carga de pagarés y anexos, firma digital externa con KIAI, gestión de convenios y parametrización del sistema.
          </p>
        </section>

        <!-- 02 Acceso y roles -->
        <section
          id="acceso-roles"
          class="scroll-mt-20 space-y-4 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">02</span>
            <h2 class="text-xl font-bold text-foreground">
              Acceso y roles
            </h2>
          </div>
          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed">
            El acceso se realiza con tus credenciales internas desde la pantalla de inicio de sesión. El menú lateral se adapta automáticamente a los permisos de tu rol:
          </p>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="rounded-xl border border-default bg-card p-4 space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-semibold text-foreground">Asesor (adviser)</span>
                <UBadge
                  color="info"
                  variant="subtle"
                  size="sm"
                >
                  Operativo
                </UBadge>
              </div>
              <p class="text-sm text-muted-foreground">
                Gestiona el día a día de créditos: <strong class="text-foreground">Solicitudes</strong>, <strong class="text-foreground">Gestión firmas</strong>, <strong class="text-foreground">Convenios</strong> y este <strong class="text-foreground">Manual de uso</strong>. No tiene acceso a Usuarios, Reportes ni Parametrización.
              </p>
            </div>
            <div class="rounded-xl border border-default bg-card p-4 space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-semibold text-foreground">Administrador (administrator)</span>
                <UBadge
                  color="primary"
                  variant="subtle"
                  size="sm"
                >
                  Control total
                </UBadge>
              </div>
              <p class="text-sm text-muted-foreground">
                Incluye todo lo operativo del asesor más <strong class="text-foreground">Reportes</strong>, <strong class="text-foreground">Usuarios</strong> y la sección completa de <strong class="text-foreground">Parametrización</strong> (Configuraciones, Roles, Permisos, Módulos, CMS, Carrusel y API Proveedores).
              </p>
            </div>
          </div>
        </section>

        <!-- 03 Panel de inicio -->
        <section
          id="panel-inicio"
          class="scroll-mt-20 space-y-3 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">03</span>
            <h2 class="text-xl font-bold text-foreground">
              Panel de inicio
            </h2>
          </div>
          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed">
            Al iniciar sesión en <strong class="text-foreground">Inicio</strong> (<code class="text-xs">/dash</code>), verás la vista de gestión para administrador/asesor con accesos directos a las bandejas operativas, resumen de actividad y la barra superior con tus notificaciones y menú de usuario.
          </p>
        </section>

        <!-- 04 Flujo extremo a extremo -->
        <section
          id="flujo-operativo"
          class="scroll-mt-20 space-y-4 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">04</span>
            <h2 class="text-xl font-bold text-foreground">
              Flujo extremo a extremo
            </h2>
          </div>
          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed">
            Una vez el trabajador envía su solicitud a validación, el trámite recorre las siguientes etapas dentro del panel:
          </p>
          <div class="rounded-xl border border-default bg-card p-5">
            <ol class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <li
                v-for="item in flujoOperativo"
                :key="item.paso"
                class="flex items-start gap-3 rounded-lg bg-muted/40 p-3"
              >
                <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  {{ item.paso }}
                </span>
                <div>
                  <p class="text-sm font-semibold text-foreground">
                    {{ item.titulo }}
                  </p>
                  <p class="text-xs text-muted-foreground mt-0.5">
                    {{ item.detalle }}
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </section>

        <!-- 05 Solicitudes -->
        <section
          id="solicitudes"
          class="scroll-mt-20 space-y-3 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">05</span>
            <h2 class="text-xl font-bold text-foreground">
              Solicitudes
            </h2>
          </div>
          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed">
            En <strong class="text-foreground">Administración → Solicitudes</strong> encuentras la bandeja general de créditos radicados:
          </p>
          <ul class="list-disc pl-5 space-y-2 text-sm sm:text-base text-muted-foreground">
            <li><strong class="text-foreground">Listado y filtros:</strong> busca por radicado, documento, nombre o filtra por estado (especialmente <em>Enviado para validación</em>).</li>
            <li><strong class="text-foreground">Detalle:</strong> revisa la información del solicitante, datos laborales, ingresos, referencias, codeudores y los documentos cargados.</li>
            <li><strong class="text-foreground">Edición:</strong> corrige campos puntuales cuando el proceso interno lo requiera antes de aprobar o generar el documento final.</li>
          </ul>
        </section>

        <!-- 06 Aprobación, rechazo y desestimación -->
        <section
          id="aprobacion-decision"
          class="scroll-mt-20 space-y-4 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">06</span>
            <h2 class="text-xl font-bold text-foreground">
              Aprobación, rechazo y desestimación
            </h2>
          </div>
          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed">
            Desde la pantalla de <strong class="text-foreground">Acciones</strong> de una solicitud registras la decisión del estudio y el sistema notifica automáticamente al solicitante:
          </p>
          <div class="space-y-2.5">
            <div
              v-for="item in estadosFaseAdmin"
              :key="item.estado"
              class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-lg border border-default bg-card p-3.5"
            >
              <div class="sm:w-52 shrink-0">
                <UBadge
                  :color="item.color"
                  variant="subtle"
                >
                  {{ item.estado }}
                </UBadge>
              </div>
              <p class="text-sm text-muted-foreground">
                {{ item.descripcion }}
              </p>
            </div>
          </div>
        </section>

        <!-- 07 Firmantes y anexos -->
        <section
          id="firmantes-anexos"
          class="scroll-mt-20 space-y-3 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">07</span>
            <h2 class="text-xl font-bold text-foreground">
              Firmantes y anexos
            </h2>
          </div>
          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed">
            Antes de enviar a firma digital, verifica en el módulo de firma de la solicitud:
          </p>
          <ul class="list-disc pl-5 space-y-2 text-sm sm:text-base text-muted-foreground">
            <li><strong class="text-foreground">Firmantes:</strong> confirma que el titular (y cada codeudor, si aplica) tenga un correo electrónico válido y el orden correcto de firma secuencial.</li>
            <li><strong class="text-foreground">Anexos:</strong> carga los documentos legales que acompañan el crédito (pagarés, cartas de instrucciones u oficios) junto con el PDF de la solicitud.</li>
          </ul>
        </section>

        <!-- 08 Gestión de firmas (KIAI) -->
        <section
          id="gestion-firmas"
          class="scroll-mt-20 space-y-4 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">08</span>
            <h2 class="text-xl font-bold text-foreground">
              Gestión de firmas (KIAI)
            </h2>
          </div>
          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed">
            En <strong class="text-foreground">Administración → Gestión firmas</strong> controlas el ciclo completo con la plataforma externa KIAI:
          </p>
          <ol class="list-decimal pl-5 space-y-2 text-sm sm:text-base text-muted-foreground">
            <li><strong class="text-foreground">Iniciar firmado:</strong> con la solicitud en estado <em>Aprobada</em>, PDF generado y firmantes con correo válido, activa el envío a KIAI. La solicitud pasa a <em>Pendiente de firmado</em>.</li>
            <li><strong class="text-foreground">Qué recibe el afiliado:</strong> KIAI envía un correo de invitación a cada firmante (titular primero y luego codeudores en orden) para autenticarse por OTP y aplicar firma CLICK.</li>
            <li><strong class="text-foreground">Monitor e historial:</strong> consulta el avance en tiempo real desde el monitor o el historial de la solicitud. El sistema sincroniza el estado periódicamente hasta pasar a <em>Firmado</em>.</li>
            <li><strong class="text-foreground">Cancelar y reenviar:</strong> si hay un error en el correo o en un anexo, cancela el proceso activo (la solicitud vuelve a <em>Aprobada</em>), corrige los datos y vuelve a iniciar el firmado.</li>
          </ol>
        </section>

        <!-- 09 Convenios -->
        <section
          id="convenios"
          class="scroll-mt-20 space-y-3 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">09</span>
            <h2 class="text-xl font-bold text-foreground">
              Convenios
            </h2>
          </div>
          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed">
            En <strong class="text-foreground">Administración → Convenios</strong> puedes consultar, crear y editar las empresas empleadoras con convenio vigente (NIT, razón social y estado), utilizadas durante la validación de los trabajadores afiliados.
          </p>
        </section>

        <!-- 10 Usuarios y RBAC -->
        <section
          id="usuarios-rbac"
          class="scroll-mt-20 space-y-3 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">10</span>
            <h2 class="text-xl font-bold text-foreground">
              Usuarios y RBAC
            </h2>
            <UBadge
              color="primary"
              variant="subtle"
              size="xs"
            >
              Solo Administrador
            </UBadge>
          </div>
          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed">
            El control de acceso se gestiona desde cuatro módulos:
          </p>
          <ul class="list-disc pl-5 space-y-2 text-sm sm:text-base text-muted-foreground">
            <li><strong class="text-foreground">Usuarios:</strong> crear, editar, activar/desactivar cuentas y asignar roles.</li>
            <li><strong class="text-foreground">Roles:</strong> consultar y asignar permisos específicos a cada rol del sistema.</li>
            <li><strong class="text-foreground">Permisos:</strong> catálogo de permisos granulares que protegen pantallas y acciones.</li>
            <li><strong class="text-foreground">Módulos:</strong> controla los ítems visibles en el menú lateral y los permisos requeridos por cada sección.</li>
          </ul>
        </section>

        <!-- 11 CMS, carrusel y configuraciones -->
        <section
          id="cms-configuraciones"
          class="scroll-mt-20 space-y-3 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">11</span>
            <h2 class="text-xl font-bold text-foreground">
              CMS, carrusel y configuraciones
            </h2>
            <UBadge
              color="primary"
              variant="subtle"
              size="xs"
            >
              Solo Administrador
            </UBadge>
          </div>
          <ul class="list-disc pl-5 space-y-2 text-sm sm:text-base text-muted-foreground">
            <li><strong class="text-foreground">CMS y Carrusel:</strong> actualiza los textos e imágenes del portal público (Inicio, Productos, Nosotros y Contacto) sin necesidad de despliegues técnicos.</li>
            <li><strong class="text-foreground">Configuraciones:</strong> parámetros generales de operación del sistema.</li>
            <li><strong class="text-foreground">API Proveedores:</strong> catálogo de integraciones externas y sus endpoints configurados.</li>
            <li><strong class="text-foreground">Reportes:</strong> consultas y métricas consolidadas de solicitudes y operación.</li>
          </ul>
        </section>

        <!-- 12 Preguntas frecuentes -->
        <section
          id="preguntas-frecuentes"
          class="scroll-mt-20 space-y-4 border-t border-default pt-8"
        >
          <div class="flex items-center gap-3">
            <span class="text-sm font-mono font-semibold text-primary">12</span>
            <h2 class="text-xl font-bold text-foreground">
              Preguntas frecuentes
            </h2>
          </div>
          <UAccordion :items="faqItems" />
        </section>
      </div>
    </div>
  </div>
</template>
