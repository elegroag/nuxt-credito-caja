export type KiaiPagareMetodoFirma = "ADVANCED" | "CLICK" | string;

export interface KiaiPagareFormatoResumen {
  id: string;
  nombre: string;
}

export interface KiaiPagareFormatoCasilla {
  clave: string;
  rol: string;
  etiqueta: string | null;
}

export interface KiaiPagareFormatoEspacio {
  clave: string;
  etiqueta: string | null;
  tipo: "TEXTO" | "NUMERO" | "MONEDA" | "FECHA" | string;
  obligatorio: boolean;
  largoMaximo: number | null;
}

export interface KiaiPagareFormatoTablaColumna {
  clave: string;
  etiqueta?: string | null;
  tipo?: string;
  obligatorio?: boolean;
}

export interface KiaiPagareFormatoTabla {
  clave: string;
  etiqueta?: string | null;
  columnas?: KiaiPagareFormatoTablaColumna[];
  [key: string]: unknown;
}

export interface KiaiPagareFormatoDetalle {
  id: string;
  nombre: string;
  metodoFirma: KiaiPagareMetodoFirma;
  casillas: KiaiPagareFormatoCasilla[];
  espacios: KiaiPagareFormatoEspacio[];
  tablas: KiaiPagareFormatoTabla[];
}

export type KiaiPagareEstado =
  | "EN_FIRMA"
  | "FIRMADO_EN_BLANCO"
  | "LLENADO"
  | "ANULADO"
  | "PAGADO"
  | "CANCELADO"
  | string;

export interface KiaiPagareFirmante {
  nombre: string;
  correo: string;
  rol: string;
  firmo: boolean;
  firmadoEn: string | null;
}

export interface KiaiPagareResumen {
  id: string;
  numero: number;
  referencia: string | null;
  nombre: string;
  formatoId: string;
  formatoNombre: string;
  estado: KiaiPagareEstado;
  creadoEn: string;
  firmadoEn: string | null;
  llenadoEn: string | null;
  firmantes: KiaiPagareFirmante[];
}

export interface KiaiPagareLlenado {
  en: string;
  huellaEnBlanco: string | null;
  campos: Record<string, string>;
}

export interface KiaiPagareCierre {
  motivo?: string;
  observacion?: string | null;
  en?: string;
  [key: string]: unknown;
}

export interface KiaiPagareDetalle extends KiaiPagareResumen {
  metodoFirma?: KiaiPagareMetodoFirma;
  huellaVigente?: string | null;
  llenado?: KiaiPagareLlenado | null;
  cierre?: KiaiPagareCierre | null;
}

export interface KiaiPagaresListarParams {
  top?: number;
  skip?: number;
  estado?: KiaiPagareEstado | "";
  buscar?: string;
}

export interface KiaiPagaresListarResult {
  value: KiaiPagareResumen[];
  count: number;
}

/** Estados en los que KIAI suele tener PDF vigente (firmado por todos). */
export const KIAI_PAGARE_ESTADOS_CON_PDF: KiaiPagareEstado[] = [
  "FIRMADO_EN_BLANCO",
  "LLENADO",
  "PAGADO",
  "CANCELADO"
];

export const KIAI_PAGARE_ESTADOS: { value: KiaiPagareEstado; label: string }[] = [
  { value: "EN_FIRMA", label: "En firma" },
  { value: "FIRMADO_EN_BLANCO", label: "Firmado en blanco" },
  { value: "LLENADO", label: "Llenado" },
  { value: "ANULADO", label: "Anulado" },
  { value: "PAGADO", label: "Pagado" },
  { value: "CANCELADO", label: "Cancelado" }
];

export const KIAI_PAGARE_ESTADOS_VIGENTES: KiaiPagareEstado[] = [
  "EN_FIRMA",
  "FIRMADO_EN_BLANCO",
  "LLENADO"
];

export interface KiaiPagareEmitirFirmante {
  casilla: string;
  nombre: string;
  apellido?: string;
  correo: string;
  documento?: string;
  celular?: string;
}

export interface KiaiPagareEmitirPayload {
  formatoId: string;
  referencia: string;
  nombre?: string;
  enviarPorCorreo?: boolean;
  firmantes: KiaiPagareEmitirFirmante[];
}

export interface PagareEmitidoLocal {
  id: string;
  solicitud_id: string;
  kiai_pagare_id: string;
  referencia: string;
  formato_id: string;
  formato_nombre: string | null;
  estado: KiaiPagareEstado;
  numero: number | null;
  nombre: string | null;
  metodo_firma: string | null;
  emitido_por: string | null;
  ultima_consulta?: string | null;
  documento_pdf_ruta?: string | null;
  documento_descargado_en?: string | null;
  created_at: string | null;
  updated_at: string | null;
  respuesta?: KiaiPagareDetalle | null;
}
