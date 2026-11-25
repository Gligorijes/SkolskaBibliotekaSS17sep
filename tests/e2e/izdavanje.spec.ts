import { expect, test } from "@playwright/test";
import { dodajDemoKnjige } from "./podaci";

/**
 * Brzo izdavanje: bibliotekar bira knjigu iz fonda, skenira QR članske karte
 * (prefiks SB17SEP:) i potvrđuje pozajmicu. Test kreira jedan primerak,
 * vraća ga i otpisuje knjigu da ne bi ostavljao podatke.
 */
test("izdavanje knjige posle skeniranja članske karte", async ({ page }) => {
  test.setTimeout(60_000);
  const ids = await dodajDemoKnjige(page, 1);
  const bookId = ids[0];

  try {
    const detail = await page.request.get(`/api/books/${bookId}`);
    expect(detail.ok()).toBeTruthy();
    const book = (await detail.json()) as { title: string };

    const copies = await page.request.get(`/api/bibliotekar/izdavanje?bookId=${bookId}`);
    expect(copies.ok()).toBeTruthy();
    const copyData = (await copies.json()) as { copies: Array<{ barcode: string }> };
    expect(copyData.copies.length).toBeGreaterThan(0);
    const barcode = copyData.copies[0].barcode;

    await page.goto("/bibliotekar");

    // 1. Knjiga – E2E testovi rade paralelno, pa biramo tačno ovaj ID.
    await page.getByTestId("izdavanje-pretraga").fill(book.title);
    await page.getByRole("button", { name: /pretraži/i }).click();
    await page.getByTestId(`izdavanje-rezultat-${bookId}`).click();
    await expect(page.getByText(/Izabrana knjiga/i)).toBeVisible();

    // 2. Članska kartica – QR učenika nosi prefiks SB17SEP:.
    const clan = page.getByTestId("izdavanje-clan");
    await clan.getByRole("textbox").fill("SB17SEP:UC-0001");
    await clan.getByRole("button", { name: /^potvrdi$/i }).click();
    await expect(clan.getByText(/ucenik1|UC-0001/i)).toBeVisible();

    // 3. Potvrda
    await page.getByTestId("izdavanje-potvrdi").click();
    await expect(page.getByRole("status").filter({ hasText: book.title })).toBeVisible();

    // Vraćamo isti primerak da stanje učenika ostane nepromenjeno.
    const vracanje = await page.request.post("/api/loans/return", { data: { barcode } });
    expect(vracanje.ok()).toBeTruthy();
  } finally {
    // Sesija bibliotekara već postoji iz dodajDemoKnjige – nema nove prijave.
    for (const id of ids) {
      const res = await page.request.delete(`/api/books/${id}`, {
        data: { reason: "E2E cleanup" },
      });
      expect(res.ok()).toBeTruthy();
    }
  }
});
