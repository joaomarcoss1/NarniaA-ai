import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const appDir = path.resolve(process.cwd(), "src/app/(app)");

function read(relativePath: string) {
  return fs.readFileSync(path.join(appDir, relativePath), "utf8");
}

describe("Next.js client/server boundaries", () => {
  it("keeps every DataList page as a Client Component", () => {
    const pages = [
      "produtos/page.tsx",
      "vendas/page.tsx",
      "usuarios/page.tsx",
      "despesas/page.tsx",
      "alertas/page.tsx",
    ];

    for (const page of pages) {
      expect(read(page).trimStart().startsWith('"use client";')).toBe(true);
    }
  });

  it("redirects unauthenticated dashboard requests instead of throwing UNAUTHORIZED", () => {
    const dashboard = read("page.tsx");
    expect(dashboard).toContain('redirect("/login")');
    expect(dashboard).not.toContain("requireUser()");
  });
});
