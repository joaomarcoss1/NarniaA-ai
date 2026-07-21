import crypto from "node:crypto";

export function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function isWeakPin(pin: string) {
  return /^(\d)\1+$/.test(pin) || ["1234", "12345", "123456", "4321", "54321", "654321", "0000", "1111"].includes(pin);
}

export function hashPin(pin: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const iterations = 210000;
  const digest = crypto.pbkdf2Sync(pin, salt, iterations, 32, "sha256").toString("hex");
  return `pbkdf2$${iterations}$${salt}$${digest}`;
}

export function verifyPin(pin: string, stored: string | null | undefined) {
  if (!stored) return false;
  const [kind, iterationsRaw, salt, expectedHex] = stored.split("$");
  if (kind !== "pbkdf2" || !iterationsRaw || !salt || !expectedHex) return false;
  const iterations = Number(iterationsRaw);
  if (!Number.isInteger(iterations) || iterations < 100000) return false;
  const actual = crypto.pbkdf2Sync(pin, salt, iterations, 32, "sha256");
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
