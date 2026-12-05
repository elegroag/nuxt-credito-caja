import { describe, it, expect } from "vitest";
import {
  hashUserPassword,
  verifyUserPassword,
  BCRYPT_ROUNDS
} from "~~/server/utils/password-hash";

describe("password-hash", () => {
  it("expone 10 rounds por defecto", () => {
    expect(BCRYPT_ROUNDS).toBe(10);
  });

  it("hashea y no devuelve el texto plano", () => {
    const plain = "Secreta123!";
    const hashed = hashUserPassword(plain);

    expect(hashed).not.toBe(plain);
    expect(hashed.startsWith("$2")).toBe(true);
  });

  it("verifica correctamente una contraseña hasheada", () => {
    const plain = "Secreta123!";
    const hashed = hashUserPassword(plain);

    expect(verifyUserPassword(plain, hashed)).toBe(true);
    expect(verifyUserPassword("otra-clave", hashed)).toBe(false);
  });

  it("produce hashes distintos para la misma entrada (salt)", () => {
    const plain = "Secreta123!";
    expect(hashUserPassword(plain)).not.toBe(hashUserPassword(plain));
  });
});
