<script setup lang="ts">
definePageMeta({
  layout: "public"
});

useSeoMeta({
  title: "Manual de uso — Trabajador | Comfaca Crédito",
  description:
    "Guía paso a paso para trabajadores afiliados: registro, simulación, solicitud de crédito, carga de documentos y firma digital de pagarés."
});

interface ManualSection {
  id: string;
  numero: string;
  titulo: string;
  icono: string;
}

const secciones: ManualSection[] = [
  { id: "introduccion", numero: "01", titulo: "Introducción", icono: "i-lucide-book-open" },
  { id: "cuenta-acceso", numero: "02", titulo: "Crear cuenta e ingresar", icono: "i-lucide-user-check" },
  { id: "panel-inicio", numero: "03", titulo: "Panel de inicio", icono: "i-lucide-layout-dashboard" },
  { id: "simulador", numero: "04", titulo: "Simulador de crédito", icono: "i-lucide-calculator" },
  { id: "solicitud-wizard", numero: "05", titulo: "Solicitud de crédito", icono: "i-lucide-clipboard-list" },
  { id: "documentos", numero: "06", titulo: "Carga de documentos", icono: "i-lucide-file-up" },
  { id: "envio-validacion", numero: "07", titulo: "Envío a validación", icono: "i-lucide-send" },
  { id: "seguimiento", numero: "08", titulo: "Seguimiento de solicitudes", icono: "i-lucide-activity" },
  { id: "firma-pagares", numero: "09", titulo: "Firma de pagarés y documentos", icono: "i-lucide-pen-tool" },
  { id: "perfil-datos", numero: "10", titulo: "Perfil, oficinas y términos", icono: "i-lucide-user-cog" },
  { id: "preguntas-frecuentes", numero: "11", titulo: "Preguntas frecuentes", icono: "i-lucide-help-circle" }
];

const flujoPasos = [
  { paso: "1", titulo: "Registro / Ingreso", detalle: "Crea tu cuenta y verifica tu correo" },
  { paso: "2", titulo: "Simulador", detalle: "Elige línea, monto y plazo" },
  { paso: "3", titulo: "Solicitud", detalle: "Completa el formulario paso a paso" },
  { paso: "4", titulo: "Documentos", detalle: "Adjunta los soportes requeridos" },
  { paso: "5", titulo: "Validación", detalle: "Envía tu solicitud al equipo Comfaca" },
  { paso: "6", titulo: "Firma KIAI", detalle: "Firma pagarés y anexos desde tu correo" }
];

const wizardPasos = [
  { titulo: "Solicitud", descripcion: "Confirma la línea de crédito, valor solicitado y plazo." },
  { titulo: "Datos del solicitante", descripcion: "Verifica tu información personal, documento y contacto." },
  { titulo: "Cónyuge", descripcion: "Registra los datos de tu cónyuge si aplica según tu estado civil." },
  { titulo: "Información laboral", descripcion: "Empresa empleadora, cargo, antigüedad y tipo de contrato." },
  { titulo: "Ingresos", descripcion: "Salario mensual y otros ingresos demostrables." },
  { titulo: "Información económica", descripcion: "Resumen de egresos y capacidad de pago." },
  { titulo: "Propiedades", descripcion: "Bienes inmuebles o vehículos a tu nombre, si cuentas con ellos." },
  { titulo: "Deudas", descripcion: "Obligaciones financieras vigentes para el estudio de crédito." },
  { titulo: "Referencias", descripcion: "Referencias personales y familiares con teléfono de contacto." },
  { titulo: "Codeudores (si aplica)", descripcion: "Vincula codeudores cuando la línea o el monto lo requieran." },
  { titulo: "Revisión y generación", descripcion: "Verifica toda la información antes de radicar la solicitud." }
];

const estadosSolicitud = [
  {
    estado: "Postulado",
    color: "info" as const,
    descripcion: "Tu solicitud fue radicada. Aún debes completar la carga de documentos y enviarla a validación."
  },
  {
    estado: "Enviado para validación",
    color: "warning" as const,
    descripcion: "Un asesor de Comfaca está revisando tus datos y documentos."
  },
  {
    estado: "Aprobada",
    color: "success" as const,
    descripcion: "Tu crédito fue aprobado. El asesor preparará los pagarés y anexos para firma digital."
  },
  {
    estado: "Pendiente de firmado",
    color: "primary" as const,
    descripcion: "El proceso de firma está activo en KIAI. Revisa tu correo electrónico para firmar."
  },
  {
    estado: "Firmado",
    color: "success" as const,
    descripcion: "Todos los firmantes (titular y codeudores si aplica) completaron la firma digital."
  },
  {
    estado: "Rechazada / Desestimada",
    color: "error" as const,
    descripcion: "La solicitud no pudo continuar. Consulta las notificaciones o comunícate con un asesor."
  }
];

const faqItems = [
  {
    label: "No recibí el correo de verificación al crear mi cuenta",
    content:
      "Revisa las carpetas de Spam, Correo no deseado o Promociones. Verifica que hayas escrito bien tu correo electrónico al registrarte. Si el problema persiste, intenta solicitar un nuevo código desde la pantalla de verificación o comunícate con Comfaca."
  },
  {
    label: "Olvidé mi contraseña o mi sesión se cerró",
    content:
      "Ingresa a la pantalla de Iniciar sesión y selecciona «Recuperar contraseña» para restablecer tu acceso mediante tu correo registrado. Por seguridad, las sesiones inactivas se cierran automáticamente y deberás ingresar nuevamente."
  },
  {
    label: "¿Puedo continuar una solicitud si no alcancé a subir todos los documentos?",
    content:
      "Sí. Tu solicitud queda guardada en estado Postulado. Cuando vuelvas a ingresar, búscala en «Mis solicitudes» en el panel de inicio, entra al detalle y selecciona «Gestionar Documentos» para retomar donde quedaste."
  },
  {
    label: "Un documento fue rechazado o está ilegible, ¿qué debo hacer?",
    content:
      "Revisa el motivo en la sección de Notificaciones o en el detalle de tu solicitud. Asegúrate de cargar archivos nítidos, completos y en los formatos permitidos (PDF o imagen clara) antes de volver a enviar."
  },
  {
    label: "Mi crédito fue aprobado pero no me ha llegado el correo para firmar",
    content:
      "La invitación de firma la envía la plataforma KIAI una vez el asesor carga los pagarés y activa el proceso. Revisa tu carpeta de Spam y confirma que el correo registrado en tu perfil sea correcto. Si tienes codeudores, recuerda que la firma es secuencial."
  },
  {
    label: "El código OTP de firma no llega o expiró",
    content:
      "Dentro de la pantalla de firma de KIAI puedes solicitar el reenvío del código OTP. Verifica tener señal o acceso a tu correo electrónico y evita cerrar la pestaña mientras llega el código."
  }
];
</script>

<template>
  <div class="min-h-screen bg-background">
    <!-- Encabezado -->
    <section class="border-b border-default bg-muted/30 py-12 sm:py-16">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="max-w-3xl">
          <div class="inline-flex items-center gap-2 text-sm font-medium text-primary mb-3">
            <UIcon
              name="i-lucide-book-open"
              class="w-4 h-4"
            />
            <span>Guía del usuario trabajador</span>
          </div>
          <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
            Manual de uso — Trabajador
          </h1>
          <p class="mt-4 text-base sm:text-lg text-muted-foreground leading-relaxed">
            Aprende paso a paso cómo simular tu crédito, radicar tu solicitud en línea, cargar los documentos requeridos y firmar tus pagarés de forma digital con Comfaca Crédito.
          </p>
          <div class="mt-6 flex flex-wrap gap-3">
            <UButton
              to="/registro"
              color="primary"
              icon="i-lucide-user-plus"
              label="Crear cuenta"
            />
            <UButton
              to="/login"
              color="neutral"
              variant="outline"
              icon="i-lucide-log-in"
              label="Iniciar sesión"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- Contenido principal + Índice -->
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <!-- Índice lateral -->
        <aside class="lg:col-span-3">
          <nav
            aria-label="Índice del manual"
            class="lg:sticky lg:top-24 rounded-xl border border-default bg-card p-4"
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

        <!-- Secciones del manual -->
        <main class="lg:col-span-9 space-y-14">
          <!-- 1. Introducción -->
          <section
            id="introduccion"
            class="scroll-mt-24 space-y-5"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">01</span>
              <h2 class="text-2xl font-bold text-foreground">
                Introducción
              </h2>
            </div>
            <p class="text-muted-foreground leading-relaxed">
              Este manual está dirigido a los <strong class="text-foreground">trabajadores afiliados a Comfaca</strong> que desean postularse a un crédito en línea. Desde el portal puedes simular cuotas, diligenciar tu solicitud, cargar soportes, consultar el estado de tu trámite y completar la firma digital de tus pagarés sin desplazarte a una oficina.
            </p>

            <!-- Flujo visual -->
            <div class="rounded-xl border border-default bg-card p-5">
              <p class="text-sm font-semibold text-foreground mb-4">
                Resumen del proceso completo
              </p>
              <ol class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <li
                  v-for="item in flujoPasos"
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

          <!-- 2. Crear cuenta e ingresar -->
          <section
            id="cuenta-acceso"
            class="scroll-mt-24 space-y-4 border-t border-default pt-10"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">02</span>
              <h2 class="text-2xl font-bold text-foreground">
                Crear cuenta e ingresar
              </h2>
            </div>
            <p class="text-muted-foreground leading-relaxed">
              Para iniciar una solicitud necesitas una cuenta activa en el portal. Puedes acceder desde los botones <strong class="text-foreground">Crear cuenta</strong> o <strong class="text-foreground">Iniciar sesión</strong> en la barra superior.
            </p>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div class="rounded-xl border border-default bg-card p-4 space-y-2">
                <div class="flex items-center gap-2 font-semibold text-foreground">
                  <UIcon
                    name="i-lucide-user-plus"
                    class="w-4 h-4 text-primary"
                  />
                  <span>Registro</span>
                </div>
                <p class="text-sm text-muted-foreground">
                  Completa tus datos básicos (tipo y número de documento, correo electrónico y contraseña). Asegúrate de usar un correo al que tengas acceso directo.
                </p>
              </div>
              <div class="rounded-xl border border-default bg-card p-4 space-y-2">
                <div class="flex items-center gap-2 font-semibold text-foreground">
                  <UIcon
                    name="i-lucide-mail-check"
                    class="w-4 h-4 text-primary"
                  />
                  <span>Verificación</span>
                </div>
                <p class="text-sm text-muted-foreground">
                  Recibirás un código en tu correo electrónico. Ingrésalo en la pantalla <strong class="text-foreground">Verificar identidad</strong> para activar tu cuenta.
                </p>
              </div>
              <div class="rounded-xl border border-default bg-card p-4 space-y-2">
                <div class="flex items-center gap-2 font-semibold text-foreground">
                  <UIcon
                    name="i-lucide-key-round"
                    class="w-4 h-4 text-primary"
                  />
                  <span>Ingreso y recuperación</span>
                </div>
                <p class="text-sm text-muted-foreground">
                  Inicia sesión con tu usuario/documento y contraseña. Si olvidaste tu clave, usa <strong class="text-foreground">Recuperar contraseña</strong> para restablecerla.
                </p>
              </div>
            </div>
          </section>

          <!-- 3. Panel de inicio -->
          <section
            id="panel-inicio"
            class="scroll-mt-24 space-y-4 border-t border-default pt-10"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">03</span>
              <h2 class="text-2xl font-bold text-foreground">
                Panel de inicio
              </h2>
            </div>
            <p class="text-muted-foreground leading-relaxed">
              Al ingresar llegarás a tu panel principal (<strong class="text-foreground">Inicio</strong>). Desde aquí controlas toda tu actividad:
            </p>
            <ul class="list-disc pl-5 space-y-2 text-muted-foreground">
              <li>
                <strong class="text-foreground">Nueva solicitud:</strong> botón principal que te lleva al simulador para elegir la línea de crédito y comenzar una postulación.
              </li>
              <li>
                <strong class="text-foreground">Mis solicitudes:</strong> listado con tus trámites activos e históricos, su número de radicado y el estado actual.
              </li>
              <li>
                <strong class="text-foreground">Menú lateral:</strong> acceso rápido a Inicio, Simulador, Contratos, Mis codeudores, Notificaciones, Perfil, Oficinas y Términos.
              </li>
            </ul>
          </section>

          <!-- 4. Simulador -->
          <section
            id="simulador"
            class="scroll-mt-24 space-y-4 border-t border-default pt-10"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">04</span>
              <h2 class="text-2xl font-bold text-foreground">
                Simulador de crédito
              </h2>
            </div>
            <p class="text-muted-foreground leading-relaxed">
              Antes de radicar tu solicitud, utiliza el <strong class="text-foreground">Simulador</strong> para conocer las condiciones estimadas de tu crédito:
            </p>
            <ol class="list-decimal pl-5 space-y-2 text-muted-foreground">
              <li>Ingresa a <strong class="text-foreground">Simulador</strong> en el menú lateral y revisa las <strong class="text-foreground">Líneas de Crédito</strong> disponibles.</li>
              <li>Selecciona la línea que mejor se ajuste a tu necesidad.</li>
              <li>Indica el monto deseado y el plazo en meses para ver la cuota mensual estimada, tasa de interés y total a pagar.</li>
              <li>Cuando estés conforme, haz clic en <strong class="text-foreground">Continuar</strong>. El sistema guardará tu simulación y te llevará directamente al formulario de solicitud.</li>
            </ol>
          </section>

          <!-- 5. Solicitud de crédito (wizard) -->
          <section
            id="solicitud-wizard"
            class="scroll-mt-24 space-y-4 border-t border-default pt-10"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">05</span>
              <h2 class="text-2xl font-bold text-foreground">
                Solicitud de crédito (paso a paso)
              </h2>
            </div>
            <p class="text-muted-foreground leading-relaxed">
              El formulario de solicitud está dividido en secciones cortas para facilitar el diligenciamiento. Completa los campos obligatorios en cada paso y avanza con el botón <strong class="text-foreground">Siguiente</strong>:
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                v-for="(paso, idx) in wizardPasos"
                :key="paso.titulo"
                class="flex items-start gap-3 rounded-lg border border-default bg-card p-3.5"
              >
                <span class="text-xs font-mono font-semibold text-primary mt-0.5">
                  {{ String(idx + 1).padStart(2, "0") }}
                </span>
                <div>
                  <p class="text-sm font-semibold text-foreground">
                    {{ paso.titulo }}
                  </p>
                  <p class="text-xs text-muted-foreground mt-0.5">
                    {{ paso.descripcion }}
                  </p>
                </div>
              </div>
            </div>
            <p class="text-sm text-muted-foreground">
              Al finalizar el paso de <strong class="text-foreground">Revisión y generación</strong>, verás el aviso de <strong class="text-foreground">Solicitud creada con éxito</strong> (estado <em>Postulado</em>) con el botón para continuar a la carga de documentos.
            </p>
          </section>

          <!-- 6. Documentos -->
          <section
            id="documentos"
            class="scroll-mt-24 space-y-4 border-t border-default pt-10"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">06</span>
              <h2 class="text-2xl font-bold text-foreground">
                Carga de documentos
              </h2>
            </div>
            <p class="text-muted-foreground leading-relaxed">
              En la pantalla <strong class="text-foreground">Carga de Documentos</strong> debes adjuntar los soportes solicitados para tu línea de crédito (por ejemplo, documento de identidad, desprendibles de nómina o certificados laborales).
            </p>
            <ul class="list-disc pl-5 space-y-2 text-muted-foreground">
              <li>Verifica la barra de progreso superior (<strong class="text-foreground">Solicitud → Documentos → Enviar para Validación</strong>).</li>
              <li>Sube archivos legibles, completos y sin recortes.</li>
              <li>Si necesitas salir antes de terminar, tus archivos cargados se conservan y puedes retomar desde <strong class="text-foreground">Mis solicitudes → Gestionar Documentos</strong>.</li>
            </ul>
          </section>

          <!-- 7. Envío a validación -->
          <section
            id="envio-validacion"
            class="scroll-mt-24 space-y-4 border-t border-default pt-10"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">07</span>
              <h2 class="text-2xl font-bold text-foreground">
                Envío a validación
              </h2>
            </div>
            <p class="text-muted-foreground leading-relaxed">
              Una vez cargados todos los documentos obligatorios, pasarás al <strong class="text-foreground">Resumen</strong> de tu solicitud:
            </p>
            <ol class="list-decimal pl-5 space-y-2 text-muted-foreground">
              <li>Revisa que tus datos y soportes estén correctos.</li>
              <li>Haz clic en <strong class="text-foreground">Enviar para Validación</strong>.</li>
              <li>El sistema generará el documento de solicitud y te mostrará la pantalla de confirmación (<strong class="text-foreground">¡Gracias por completar tu solicitud!</strong>).</li>
            </ol>
            <p class="text-sm text-muted-foreground">
              A partir de ese momento tu solicitud queda en manos del equipo de Comfaca para su estudio y aprobación.
            </p>
          </section>

          <!-- 8. Seguimiento -->
          <section
            id="seguimiento"
            class="scroll-mt-24 space-y-4 border-t border-default pt-10"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">08</span>
              <h2 class="text-2xl font-bold text-foreground">
                Seguimiento de solicitudes
              </h2>
            </div>
            <p class="text-muted-foreground leading-relaxed">
              Puedes consultar en cualquier momento el avance de tus trámites desde <strong class="text-foreground">Inicio</strong>, <strong class="text-foreground">Contratos</strong> y la campana de <strong class="text-foreground">Notificaciones</strong>. Estos son los estados principales:
            </p>
            <div class="space-y-2.5">
              <div
                v-for="item in estadosSolicitud"
                :key="item.estado"
                class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-lg border border-default bg-card p-3.5"
              >
                <div class="sm:w-48 shrink-0">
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

          <!-- 9. Firma de pagarés y documentos -->
          <section
            id="firma-pagares"
            class="scroll-mt-24 space-y-4 border-t border-default pt-10"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">09</span>
              <h2 class="text-2xl font-bold text-foreground">
                Firma de pagarés y documentos
              </h2>
            </div>
            <p class="text-muted-foreground leading-relaxed">
              Cuando un asesor aprueba tu crédito y carga los pagarés y anexos correspondientes, se inicia el proceso de <strong class="text-foreground">firma digital a través de la plataforma KIAI</strong>. No necesitas firmar dentro del panel del trabajador; la firma se realiza desde el enlace que llega a tu correo.
            </p>
            <ol class="list-decimal pl-5 space-y-2 text-muted-foreground">
              <li>Recibirás un correo electrónico con la invitación de firma de <strong class="text-foreground">KIAI</strong> (verifica que el remitente corresponda al proceso de Comfaca).</li>
              <li>Abre el enlace incluido en el correo para visualizar tu pagaré y documentos del crédito.</li>
              <li>Valida tu identidad ingresando el <strong class="text-foreground">código OTP</strong> (código temporal de verificación) enviado a tu correo o medio registrado.</li>
              <li>Lee el documento y confirma tu firma electrónica (<strong class="text-foreground">firma CLICK</strong>).</li>
              <li>Si tu crédito incluye <strong class="text-foreground">codeudores</strong>, cada codeudor recibirá su propia invitación por correo en orden secuencial hasta completar todas las firmas.</li>
            </ol>
            <div class="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">
              <strong class="text-foreground">Importante:</strong> también puedes recibir un enlace de previsualización de tu solicitud (<code class="text-xs">/firma/...</code>) para revisar el resumen antes de completar el firmado. Una vez todos los firmantes terminen en KIAI, el estado en tu portal se actualizará automáticamente a <strong class="text-foreground">Firmado</strong>.
            </div>
          </section>

          <!-- 10. Perfil y datos -->
          <section
            id="perfil-datos"
            class="scroll-mt-24 space-y-4 border-t border-default pt-10"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">10</span>
              <h2 class="text-2xl font-bold text-foreground">
                Perfil, oficinas y términos
              </h2>
            </div>
            <ul class="list-disc pl-5 space-y-2 text-muted-foreground">
              <li>
                <strong class="text-foreground">Mi perfil:</strong> mantén actualizados tu correo electrónico y teléfono para recibir sin inconvenientes las notificaciones y enlaces de firma.
              </li>
              <li>
                <strong class="text-foreground">Mis codeudores:</strong> consulta las personas vinculadas como codeudores en tus solicitudes.
              </li>
              <li>
                <strong class="text-foreground">Oficinas:</strong> consulta los puntos de atención y datos generales de crédito de Comfaca.
              </li>
              <li>
                <strong class="text-foreground">Términos:</strong> revisa las condiciones del servicio y los motivos frecuentes de rechazo antes de postularte.
              </li>
            </ul>
          </section>

          <!-- 11. Preguntas frecuentes -->
          <section
            id="preguntas-frecuentes"
            class="scroll-mt-24 space-y-4 border-t border-default pt-10"
          >
            <div class="flex items-center gap-3">
              <span class="text-sm font-mono font-semibold text-primary">11</span>
              <h2 class="text-2xl font-bold text-foreground">
                Preguntas frecuentes
              </h2>
            </div>
            <UAccordion :items="faqItems" />

            <div class="mt-8 rounded-xl border border-default bg-muted/30 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <p class="font-semibold text-foreground">
                  ¿Aún tienes dudas sobre tu solicitud?
                </p>
                <p class="text-sm text-muted-foreground mt-0.5">
                  Comunícate con nuestro equipo de atención de Comfaca Crédito.
                </p>
              </div>
              <UButton
                to="/contact"
                color="primary"
                variant="soft"
                icon="i-lucide-message-circle"
                label="Ir a Contacto"
              />
            </div>
          </section>
        </main>
      </div>
    </div>
  </div>
</template>
