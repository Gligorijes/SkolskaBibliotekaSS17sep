import { expect, test } from "@playwright/test";
import { dodajDemoKnjige, ukloniDemoKnjige } from "./podaci";

/** Javni katalog: filtri, pretraga i paginacija (bez prijave). */
test("nova pretraga čuva aktivne filtere", async ({ page }) => {
  await page.goto("/katalog?available=true");
  await page.getByRole("searchbox").fill("Andrić");
  await page.getByRole("button", { name: "Traži" }).click();
  await expect(page).toHaveURL(/available=true/);
  await expect(page).toHaveURL(/q=Andri/);
});

test("paginacija čuva filtere i omogućava povratak na prethodnu stranicu", async ({ page }) => {
  // 21 knjiga = dve stranice pri limitu 20; test ne zavisi od seedovanog fonda.
  const ids = await dodajDemoKnjige(page, 21);
  try {
    await page.goto("/katalog?sort=title");
    const next = page.getByRole("link", { name: /Sledeća/ });
    await expect(next).toBeVisible();
    await next.click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page).toHaveURL(/sort=title/);
    const prev = page.getByRole("link", { name: /Prethodna/ });
    await expect(prev).toBeVisible();
    await prev.click();
    await expect(page).toHaveURL(/page=1/);
  } finally {
    await ukloniDemoKnjige(page, ids);
  }
});

test("Obriši filtere vraća na čisti katalog", async ({ page }) => {
  await page.goto("/katalog?available=true&sort=title");
  await page.getByRole("link", { name: /Obriši sve filtere/ }).first().click();
  await expect(page).toHaveURL(/\/katalog$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("pretraga je dostupna tastaturom i ima vidljiv fokus", async ({ page }) => {
  await page.goto("/katalog");
  const search = page.getByRole("searchbox");
  await search.focus();
  await expect(search).toBeFocused();
  await search.fill("Der");
  await search.press("Enter");
  await expect(page).toHaveURL(/q=Der/);
  await expect(page.getByRole("button", { name: "Obriši pretragu" })).toBeVisible();
});

test("filter dostupnosti prikazuje broj slobodnih primeraka", async ({ page }) => {
  const ids = await dodajDemoKnjige(page, 1);
  try {
    await page.goto("/katalog?available=true");
    await expect(page.getByText(/Dostupno \(/).first()).toBeVisible();
    const countText = await page.locator("text=/Pronađeno:/").first().textContent();
    expect(countText).toMatch(/\d+/);
  } finally {
    await ukloniDemoKnjige(page, ids);
  }
});
