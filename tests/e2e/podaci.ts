import { expect, type Page } from "@playwright/test";

/** Testni podaci koje E2E kreira sam, da ne zavisi od seedovanog fonda. */
export const TEST_PASSWORD = "Biblioteka2026!";
const LIBRARIAN = "bibliotekar@biblioteka.ss17sep.edu.rs";

export async function prijaviSe(page: Page, email: string) {
  await page.goto("/prijava");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole("button", { name: /prijavi se/i }).click();
  await expect(page).not.toHaveURL(/\/prijava/);
}

/** Kreira `broj` knjiga sa po jednim slobodnim primerom i vraća njihove ID-jeve. */
export async function dodajDemoKnjige(page: Page, broj: number): Promise<string[]> {
  const run = Math.random().toString(36).slice(2, 8);
  await prijaviSe(page, LIBRARIAN);

  const ids: string[] = [];
  for (let i = 0; i < broj; i++) {
    const res = await page.request.post("/api/books", {
      data: {
        title: `E2E ${run} knjiga ${String(i + 1).padStart(3, "0")}`,
        authors: ["Testni Autor"],
        publisher: "Testni izdavač",
        publishYear: 2026,
        isbn: `978-86-E2E-${run}-${String(i).padStart(3, "0")}`,
        category: "Test",
        copies: 1,
      },
    });
    expect(res.ok()).toBeTruthy();
    ids.push((await res.json()).id as string);
  }
  return ids;
}

/**
 * Otpisuje knjige koje je test kreirao (soft delete).
 * Step-up je jednokratan i ograničen, pa se za čišćenje velikog broja redova
 * koristi redovni otpis koji ih uklanja iz kataloga, a čuva istoriju.
 */
export async function ukloniDemoKnjige(page: Page, ids: string[]) {
  for (const id of ids) {
    const res = await page.request.delete(`/api/books/${id}`, {
      data: { reason: "E2E cleanup" },
    });
    expect(res.ok()).toBeTruthy();
  }
}
