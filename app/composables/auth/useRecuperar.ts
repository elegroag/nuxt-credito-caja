import { ref, computed } from "vue";
import { useApi } from "~/composables/useApi";
import { getDefaultTipoDocumento } from "~/lib/tipos_documento";

export const PIN_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 30;

export type PasoRecuperacion = 1 | 2 | 3 | 4;

interface RecoveryRequestData {
  email_masked?: string
  expires_in_minutes?: number
}

interface RecoveryVerifyData {
  reset_token?: string
  expires_in_minutes?: number
}

interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: string
  message?: string
}

export function useRecuperar() {
  const { postJson } = useApi();

  const paso = ref<PasoRecuperacion>(1);
  const loading = ref(false);
  const error = ref("");
  const successMessage = ref("");

  const coddoc = ref(getDefaultTipoDocumento());
  const numeroDocumento = ref("");
  const maskedEmail = ref("");
  const resetToken = ref("");
  const password = ref("");
  const confirmarPassword = ref("");

  const digits = ref<string[]>(Array.from({ length: PIN_LENGTH }, () => ""));
  const countdown = ref(0);
  let countdownTimer: ReturnType<typeof setInterval> | null = null;

  const code = computed(() => digits.value.join(""));
  const isCodeComplete = computed(() => digits.value.every(d => d.length === 1));

  const isPasswordValid = computed(
    () => password.value.length >= 8 && password.value === confirmarPassword.value
  );

  const clearCountdown = () => {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  };

  const startCountdown = (seconds: number) => {
    clearCountdown();
    countdown.value = seconds;
    countdownTimer = setInterval(() => {
      if (countdown.value <= 1) {
        countdown.value = 0;
        clearCountdown();
        return;
      }
      countdown.value -= 1;
    }, 1000);
  };

  const readError = (err: unknown, fallback: string): string => {
    const e = err as { data?: { error?: string; message?: string }; message?: string };
    return e?.data?.error || e?.data?.message || e?.message || fallback;
  };

  const fillDigitsFromString = (value: string) => {
    const chars = value.replace(/\D/g, "").split("");
    digits.value = Array.from({ length: PIN_LENGTH }, (_, i) => chars[i] ?? "");
  };

  /** Paso 1: solicita el PIN de 6 dígitos al correo de la cuenta. */
  const solicitarCodigo = async (): Promise<boolean> => {
    if (loading.value) return false;
    loading.value = true;
    error.value = "";
    successMessage.value = "";

    try {
      const response = await postJson<ApiResponse<RecoveryRequestData>>(
        "/api/auth/recovery",
        { coddoc: coddoc.value, numero_documento: numeroDocumento.value }
      );

      if (!response.success || !response.data) {
        throw new Error(response.error || "No fue posible enviar el código");
      }

      maskedEmail.value = response.data.email_masked || "";
      digits.value = Array.from({ length: PIN_LENGTH }, () => "");
      paso.value = 2;
      startCountdown(RESEND_COOLDOWN_SECONDS);
      successMessage.value = "Te enviamos un código de 6 dígitos a tu correo.";
      return true;
    } catch (err: unknown) {
      error.value = readError(err, "No fue posible enviar el código.");
      return false;
    } finally {
      loading.value = false;
    }
  };

  /** Paso 2: valida el PIN y obtiene el token de restablecimiento. */
  const validarCodigo = async (): Promise<boolean> => {
    if (loading.value || !isCodeComplete.value) return false;
    loading.value = true;
    error.value = "";
    successMessage.value = "";

    try {
      const response = await postJson<ApiResponse<RecoveryVerifyData>>(
        "/api/auth/recovery-verify",
        {
          coddoc: coddoc.value,
          numero_documento: numeroDocumento.value,
          codigo: code.value
        }
      );

      if (!response.success || !response.data?.reset_token) {
        throw new Error(response.error || "Código inválido");
      }

      resetToken.value = response.data.reset_token;
      clearCountdown();
      paso.value = 3;
      successMessage.value = "Código validado. Define tu nueva contraseña.";
      return true;
    } catch (err: unknown) {
      error.value = readError(err, "Código inválido.");
      digits.value = Array.from({ length: PIN_LENGTH }, () => "");
      return false;
    } finally {
      loading.value = false;
    }
  };

  /** Paso 3: cambia la contraseña con el token emitido. */
  const restablecerPassword = async (): Promise<boolean> => {
    if (loading.value || !isPasswordValid.value) return false;
    loading.value = true;
    error.value = "";
    successMessage.value = "";

    try {
      const response = await postJson<ApiResponse<{ username?: string }>>(
        "/api/auth/recovery-password",
        {
          reset_token: resetToken.value,
          password: password.value,
          confirmar_password: confirmarPassword.value
        }
      );

      if (!response.success) {
        throw new Error(response.error || "No fue posible restablecer la contraseña");
      }

      password.value = "";
      confirmarPassword.value = "";
      resetToken.value = "";
      paso.value = 4;
      successMessage.value = "Contraseña actualizada. Ya puedes iniciar sesión.";
      return true;
    } catch (err: unknown) {
      error.value = readError(err, "No fue posible restablecer la contraseña.");
      return false;
    } finally {
      loading.value = false;
    }
  };

  const reenviarCodigo = async (): Promise<boolean> => {
    if (loading.value || countdown.value > 0) return false;
    return await solicitarCodigo();
  };

  const volverPaso = (destino: PasoRecuperacion) => {
    error.value = "";
    successMessage.value = "";
    paso.value = destino;
  };

  const dispose = () => clearCountdown();

  return {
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
    code,
    isCodeComplete,
    isPasswordValid,
    fillDigitsFromString,
    solicitarCodigo,
    validarCodigo,
    restablecerPassword,
    reenviarCodigo,
    volverPaso,
    dispose
  };
}
