import { describe, expect, it } from "vitest";
import { normalizeName } from "../src/lib/identity";

describe("identificação por nome", () => {
  it("normaliza espaços, caixa e acentos", () => {
    expect(normalizeName("  JOÃO   MARCOS ")).toBe("joao marcos");
  });

  it("preserva palavras e remove somente diferenças de escrita", () => {
    expect(normalizeName("Maria da Conceição")).toBe("maria da conceicao");
  });
});
