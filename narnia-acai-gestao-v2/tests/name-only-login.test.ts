import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (relativePath: string) => fs.readFileSync(path.join(root, relativePath), "utf8");

describe("login somente pelo nome", () => {
  it("não solicita nem valida PIN na interface ou rota de login", () => {
    const page = read("src/app/login/page.tsx");
    const route = read("src/app/api/auth/login/route.ts");
    expect(page).not.toMatch(/name="pin"|PIN pessoal|Digite.*PIN/i);
    expect(route).not.toMatch(/pinSchema|verifyPin|pin_hash|auth_login_attempts/);
    expect(route).toContain('form.get("name")');
  });

  it("remove PIN da criação e edição de usuários", () => {
    const createRoute = read("src/app/api/users/route.ts");
    const updateRoute = read("src/app/api/users/[id]/route.ts");
    const manager = read("src/components/UserManager.tsx");
    expect(createRoute).not.toMatch(/pin_hash|hashPin|pinSchema/);
    expect(updateRoute).not.toMatch(/pin_hash|hashPin|pinSchema/);
    expect(manager).not.toMatch(/Redefinir PIN|PIN inicial/);
  });
});
