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
