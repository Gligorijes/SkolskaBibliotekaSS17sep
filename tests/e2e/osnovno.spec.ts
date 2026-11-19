import { expect, test } from "@playwright/test";

/** Osnovni dimi tok: katalog → prijava → profil → odjava. */
test("posećivanje kataloga bez prijave", async ({ page }) => {
  await page.goto("/katalog");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("searchbox")).toBeVisible();
});

test("prijava i prikaz profila", async ({ page }) => {
  await page.goto("/prijava");
  await page.getByLabel("Email", { exact: true }).fill("ucenik1@skola.ss17sep.edu.rs");
  await page.getByLabel("Lozinka", { exact: true }).fill("Biblioteka2026!");
  await page.getByRole("button", { name: /prijavi se/i }).click();
  // Sačekaj da prijava postavi cookie i izvrši redirekciju pre navigacije.
  await expect(page).not.toHaveURL(/\/prijava/);
  await page.goto("/profil");
  await expect(page.getByRole("heading", { name: /moj profil/i })).toBeVisible();
  await expect(page.locator("dt").filter({ hasText: /članski broj/i })).toBeVisible();
});

test("responzivnost na mobilnom ekranu", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await expect(page.getByRole("navigation")).toBeVisible();
  const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
  expect(bodyWidth).toBeLessThanOrEqual(360);
});
