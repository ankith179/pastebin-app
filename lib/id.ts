import { randomInt } from "node:crypto";

const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/**
 * 10 characters from a 62-symbol alphabet = 62^10 (~8.4e17) possibilities,
 * generated with a CSPRNG so links are unguessable. Collisions are handled
 * by retrying on the primary-key conflict at insert time.
 */
export function generateId(length = 10): string {
  let id = "";
  for (let i = 0; i < length; i++) {
    id += ALPHABET[randomInt(ALPHABET.length)];
  }
  return id;
}

export function isValidId(id: string): boolean {
  return /^[A-Za-z0-9]{6,32}$/.test(id);
}
