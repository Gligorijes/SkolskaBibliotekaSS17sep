import { expect, test } from "@playwright/test";
import { prijaviSe, ukloniDemoKnjige } from "./podaci";

/** Ulaz ka fondu mora biti vidljiv i bibliotekaru i administratoru. */
test("ulaz ka upravljanju fondom je vidljiv posle prijave", async ({ browser }) => {
  for (const email of [
    "bibliotekar@biblioteka.ss17sep.edu.rs",
    "admin@biblioteka.ss17sep.edu.rs",
  ]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await prijaviSe(page, email);
      await page.goto("/");
      const link = page.getByRole("link", { name: "Upravljanje fondom" }).first();
      await expect(link).toBeVisible();
      await link.click();
      await expect(page.getByRole("heading", { level: 1, name: "Knjige" })).toBeVisible();
      await expect(page.getByText("Upravljanje fondom", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Dodaj knjigu" })).toBeVisible();
    } finally {
      await context.close();
    }
  }
});

/** Bibliotekar ručno unosi knjigu, menja je i dodaje fizički primerak. */
test("ručno upravljanje fondom: unos, izmena i dodavanje primerka", async ({ page }) => {
  const tag = Math.random().toString(36).slice(2, 8).toUpperCase();
  const naslov = `Ručno uneta knjiga ${tag}`;
  const izmenjen = `${naslov} – izmenjena`;

  await prijaviSe(page, "bibliotekar@biblioteka.ss17sep.edu.rs");

  let id: string | undefined;
  try {
    await page.goto("/bibliotekar/knjige");
    await expect(page.getByRole("heading", { level: 1, name: "Knjige" })).toBeVisible();
    await expect(page.getByText("Upravljanje fondom", { exact: true })).toBeVisible();

    const obrazac = page.locator("form.card").first();
    await obrazac.getByLabel("Naslov").fill(naslov);
    await obrazac.getByLabel(/Autori/).fill("Testni Autor");
    await obrazac.getByLabel("Broj primeraka").fill("1");
    await obrazac.getByRole("button", { name: "Dodaj knjigu" }).click();

    const red = page.locator("li.card").filter({ hasText: naslov }).first();
    await expect(red).toBeVisible();

    await red.getByRole("button", { name: "Izmeni" }).click();
    const izmena = red.locator("form.card");
    await izmena.getByLabel("Naslov").fill(izmenjen);
    await izmena.getByRole("button", { name: "Sačuvaj izmene" }).click();

    const azuriranRed = page.locator("li.card").filter({ hasText: izmenjen }).first();
    await expect(azuriranRed).toBeVisible();
    await expect(azuriranRed).toContainText("Primerci: 1 / 1");

    await azuriranRed.getByRole("button", { name: "Dodaj primerak" }).click();
    const obrazacPrimerka = azuriranRed.locator("form").filter({ hasText: "Novi primerak" });
    await obrazacPrimerka.getByRole("button", { name: "Dodaj primerak" }).click();

    const konacanRed = page.locator("li.card").filter({ hasText: izmenjen }).first();
    await expect(konacanRed).toContainText("Primerci: 2 / 2");

    const res = await page.request.get(`/api/books?q=${encodeURIComponent(izmenjen)}`);
    const data = await res.json();
    id = (data.items ?? []).find((b: { title: string }) => b.title === izmenjen)?.id as string | undefined;
    expect(id).toBeTruthy();
  } finally {
    if (id) await ukloniDemoKnjige(page, [id]);
  }
});
