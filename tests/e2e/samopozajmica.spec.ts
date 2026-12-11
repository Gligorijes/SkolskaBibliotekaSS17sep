import { expect, test } from "@playwright/test";
import { dodajDemoKnjige, prijaviSe } from "./podaci";

const BIBLIOTEKAR = "bibliotekar@biblioteka.ss17sep.edu.rs";
const UCENIK = "ucenik1@skola.ss17sep.edu.rs";

/**
 * Brzo izdavanje mora da ostane zaštićeno: učenik sme da skenira samo svoju
 * člansku karticu, a ne tuđu. Test koristi API jer se ova provera ne sme
 * oslanjati na klijentsko skrivanje dugmeta.
 */
test("samopozajmica odbija tuđu člansku karticu", async ({ page }) => {
  test.setTimeout(60_000);
  const ids = await dodajDemoKnjige(page, 1);
  const bookId = ids[0];
  let issuedBarcode: string | null = null;

  try {
    const copies = await page.request.get(`/api/bibliotekar/izdavanje?bookId=${bookId}`);
    expect(copies.ok()).toBeTruthy();
    const copyData = (await copies.json()) as { copies: Array<{ barcode: string }> };
    const barcode = copyData.copies[0]?.barcode;
    expect(barcode).toBeTruthy();

    await prijaviSe(page, UCENIK);

    const tudja = await page.request.post("/api/loans", {
      data: { memberNumber: "UC-0002", barcode, presenceConfirmed: true },
    });
    expect(tudja.status()).toBe(403);
    expect((await tudja.json()).error).toContain("svoju");

    // Bez potvrde prisustva samopozajmica se odbija (400).
    const bezPrisustva = await page.request.post("/api/loans", {
      data: { memberNumber: "SB17SEP:UC-0001", barcode },
    });
    expect(bezPrisustva.status()).toBe(400);
    expect((await bezPrisustva.json()).error).toContain("prisutan");

    const svoja = await page.request.post("/api/loans", {
      data: { memberNumber: "SB17SEP:UC-0001", barcode, presenceConfirmed: true },
    });
    expect(svoja.status()).toBe(201);
    const loan = (await svoja.json()) as { loan: { id: string } };
    expect(loan.loan.id).toBeTruthy();
    issuedBarcode = barcode;
  } finally {
    await prijaviSe(page, BIBLIOTEKAR);
    if (issuedBarcode) {
      const vracanje = await page.request.post("/api/loans/return", {
        data: { barcode: issuedBarcode },
      });
      expect(vracanje.ok()).toBeTruthy();
    }
    for (const id of ids) {
      const res = await page.request.delete(`/api/books/${id}`, {
        data: { reason: "E2E cleanup" },
      });
      expect(res.ok()).toBeTruthy();
    }
  }
});
