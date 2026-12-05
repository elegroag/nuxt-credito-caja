export interface CommandOption {
  /** Nombre del flag sin guiones, p. ej. `force` */
  flag: string
  /** Alias corto de una letra, p. ej. `f` */
  short?: string
  description: string
  /** El flag requiere un valor */
  value?: boolean
  /** Valor por defecto si no se pasa */
  default?: string
}

export interface CommandContext {
  /** Nombre del comando invocado */
  name: string
  /** Argumentos posicionales */
  args: string[]
  /** Opciones parseadas (`--flag valor` / `-f valor`) */
  options: Record<string, string | boolean>
}

export interface CommandDefinition {
  /** Nombre invocable, p. ej. `db:seed` */
  name: string
  description: string
  /** Texto de uso, p. ej. `db:seed [--force]` */
  usage?: string
  options?: CommandOption[]
  /** Grupo para el listado */
  group?: string
  run: (ctx: CommandContext) => Promise<number | void> | number | void
}

export function defineCommand(definition: CommandDefinition): CommandDefinition {
  return definition;
}
