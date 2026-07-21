import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { can } from "../src/lib/permissions";

const root = process.cwd();
const read = (relativePath: string) => fs.readFileSync(path.join(root, relativePath), "utf8");

describe("edição e exclusão segura de lançamentos", () => {
  it("restringe edição, exclusão e saldo direto ao administrador", () => {
    expect(can("admin", "sales:edit")).toBe(true);
    expect(can("admin", "sales:delete")).toBe(true);
    expect(can("admin", "expenses:edit")).toBe(true);
    expect(can("admin", "expenses:delete")).toBe(true);
    expect(can("admin", "stock:set")).toBe(true);
    expect(can("operator", "sales:edit")).toBe(false);
    expect(can("operator", "expenses:delete")).toBe(false);
    expect(can("operator", "stock:set")).toBe(false);
  });

  it("possui funções transacionais e exclusão lógica na migration incremental", () => {
    const migration = read("supabase/migrations/005_edit_delete_and_direct_stock.sql");
    expect(migration).toContain("update_sale_v1");
    expect(migration).toContain("delete_sale_v1");
    expect(migration).toContain("delete_expense_v1");
    expect(migration).toContain("set_stock_balance_v1");
    expect(migration).toContain("is_deleted boolean not null default false");
    expect(migration).toContain("sale_edit_reversal");
    expect(migration).toContain("sale_delete_reversal");
  });

  it("mantém lançamentos excluídos fora dos relatórios comuns", () => {
    const reports = read("src/lib/reports.ts");
    expect(reports.match(/\.eq\("is_deleted",false\)/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
