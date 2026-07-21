import { describe, expect, it } from "vitest";
import { hashPin, isWeakPin, normalizeName, verifyPin } from "../src/lib/auth-utils";

describe("autenticação", () => {
  it("normaliza espaços, caixa e acentos", () => {
    expect(normalizeName("  JOÃO   MARCOS ")).toBe("joao marcos");
  });

  it("gera e valida um PIN sem armazenar o valor original", () => {
    const hash = hashPin("123456");
    expect(hash).not.toContain("123456");
    expect(verifyPin("123456", hash)).toBe(true);
    expect(verifyPin("654321", hash)).toBe(false);
  });

  it("rejeita PINs previsíveis", () => {
    expect(isWeakPin("1111")).toBe(true);
    expect(isWeakPin("1234")).toBe(true);
    expect(isWeakPin("5279")).toBe(false);
  });
});
