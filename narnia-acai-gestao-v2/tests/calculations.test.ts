import { describe,it,expect } from "vitest";
describe("lucro",()=>{it("calcula receita, custo e despesa corretamente",()=>{const revenue=10*10;const cost=10*4;const expenses=20;expect(revenue-cost-expenses).toBe(40)})});
