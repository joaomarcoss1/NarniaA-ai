import { expect, test } from "@playwright/test";

test("exibe login protegido por nome e PIN", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Bem-vindo de volta" })).toBeVisible();
  await expect(page.getByLabel("Seu nome")).toBeVisible();
  await expect(page.getByLabel("PIN")).toBeVisible();
  await expect(page.getByRole("button", { name: "Entrar no sistema" })).toBeVisible();
});
