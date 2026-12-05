export interface RouteAccessRule {
  path_prefix: string
  permission_key: string
  ordering: number
}

export interface UserSession {
  id: string
  username: string
  name: string
  email: string
  roles: string[]
  /** Presente en respuestas login/verify; no se guarda en cookie Nitro. */
  permissions?: string[]
  /** Presente en respuestas login/verify; no se guarda en cookie Nitro. */
  routeAccess?: RouteAccessRule[]
  numero_documento?: string
  trabajador?: {
    nit: string
    estado: string
    sucursal: string
    phone: string
    email: string
  } | null
  adviser?: {
    estado: string
    phone: string
    email: string
    codigo_funcionario: string
    tipo_funcionario: string
  } | null
}

export interface LoginCredentials {
  password: string
  /** Login por nombre de usuario (modo por defecto). */
  username?: string
  /** Login por documento (modo alternativo). */
  tipo_documento?: string
  numero_documento?: string
}

export interface RegisterPayload {
  tipo_documento: string
  numero_documento: string
  nombres: string
  apellidos: string
  telefono: string
  email: string
  confirmar_password: string
  username: string
  password: string
}

export interface RecoveryPayload {
  email: string
  phone: string
}

export interface VerifyCodePayload {
  codigo: string
  coddoc: string
  documento: string
}

export interface ResendCodePayload {
  coddoc: string
  documento: string
}

export interface JwtPayload {
  sub: number
  email: string
  roles: string[]
  iat?: number
  exp?: number
}
