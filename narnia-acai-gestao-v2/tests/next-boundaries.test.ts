import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (relativePath: string) => fs.readFileSync(path.join(root, relativePath), "utf8");

describe("limites cliente/servidor do Next.js", () => {
  it("mantém os gerenciadores interativos como Client Components", () => {
    const files = [
      "src/components/ProductManager.tsx",
      "src/components/SalesManager.tsx",
      "src/components/UserManager.tsx",
      "src/components/ExpenseManager.tsx",
      "src/components/StockMovements.tsx",
    ];
    for (const file of files) expect(read(file).trimStart().startsWith('"use client";')).toBe(true);
  });

  it("mantém o layout autenticado dinâmico e protegido", () => {
    const layout = read("src/app/(app)/layout.tsx");
    expect(layout).toContain('export const dynamic = "force-dynamic"');
    expect(layout).toContain("getSessionUser");
    expect(layout).toContain("redirect");
  });
});
