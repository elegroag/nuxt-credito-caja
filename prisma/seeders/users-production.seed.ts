/**
 * Usuarios semilla para producción.
 * Password: SEED_ADMIN_PASSWORD (admin) o SEED_DEFAULT_PASSWORD (resto).
 */
export type ProductionUserSeed = {
  username: string
  email: string
  full_name: string
  phone: string | null
  roles: string[]
  tipo_documento: string
  numero_documento: string
  nombres: string
  apellidos: string
  pin_verification: string
  /** Si true, usa SEED_ADMIN_PASSWORD cuando esté definido. */
  isAdmin?: boolean
};

export const productionUsers: ProductionUserSeed[] = [
  {
    username: "admin",
    email: "admin@comfaca.com",
    full_name: "Administrador del Sistema",
    phone: "3001234567",
    roles: ["administrator", "adviser"],
    tipo_documento: "1",
    numero_documento: "12345678",
    nombres: "Administrador",
    apellidos: "Sistema",
    pin_verification: "1234",
    isAdmin: true
  },
  {
    username: "332",
    email: "marisaenz05@yahoo.com",
    full_name: "MARITZA SAENZ REINA",
    phone: null,
    roles: ["adviser"],
    tipo_documento: "1",
    numero_documento: "40740182",
    nombres: "MARITZA SAENZ",
    apellidos: "REINA",
    pin_verification: "1234"
  },
  {
    username: "553",
    email: "edilsarc123@gmail.com",
    full_name: "EDILSA ROJAS CASTRO",
    phone: null,
    roles: ["adviser"],
    tipo_documento: "1",
    numero_documento: "40773298",
    nombres: "EDILSA ROJAS",
    apellidos: "CASTRO",
    pin_verification: "1234"
  },
  {
    username: "488",
    email: "creditos@comfaca.com",
    full_name: "LILIANA LEYTON TRUJILLO",
    phone: null,
    roles: ["adviser"],
    tipo_documento: "1",
    numero_documento: "40610986",
    nombres: "LILIANA LEYTON",
    apellidos: "TRUJILLO",
    pin_verification: "1234"
  }
];
