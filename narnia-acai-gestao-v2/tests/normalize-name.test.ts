import { describe,it,expect } from "vitest";import { normalizeName } from "../src/lib/session";
describe("normalizeName",()=>{it("ignora espaços, caixa e acentos",()=>{expect(normalizeName("  JOÃO   MARCOS ")).toBe("joao marcos")})});
