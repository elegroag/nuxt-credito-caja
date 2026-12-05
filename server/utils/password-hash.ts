import bcrypt from "bcryptjs";

/** Rounds alineados con auth, recovery y seeders del proyecto. */
export const BCRYPT_ROUNDS = 10;

/**
 * Hashea una contraseña de usuario con bcrypt.
 * Nombre distinto a `hashPassword` de nuxt-auth-utils (scrypt) para no colisionar.
 */
export function hashUserPassword(
  password: string,
  rounds: number = BCRYPT_ROUNDS
): string {
  return bcrypt.hashSync(password, rounds);
}

/**
 * Compara una contraseña en claro contra un hash bcrypt de usuario.
 */
export function verifyUserPassword(
  password: string,
  passwordHash: string
): boolean {
  return bcrypt.compareSync(password, passwordHash);
}
