import { expect, test, type Page } from "@playwright/test";
import { dodajDemoKnjige, prijaviSe } from "./podaci";

const PRVI = "ucenik2@skola.ss17sep.edu.rs";

type ReservationRow = {
  reservation: {
    id: string;
    bookId: string;
    copyId: string | null;
    status: string;
    closedAt: string | null;
  };
};

async function mojeRezervacije(page: Page): Promise<ReservationRow[]> {
  const res = await page.request.get("/api/reservations?limit=50");
  expect(res.ok()).toBeTruthy();
  return ((await res.json()).items ?? []) as ReservationRow[];
}

/**
 * Red čekanja: duplikat se odbija, otkazivanje zatvara rezervaciju, a vraćanje
 * primerka unapređuje sledeću rezervaciju u `ready` i zauzima primerak.
 */
test("rezervacija: duplikat, otkazivanje i unapređenje pri vraćanju", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const ids = await dodajDemoKnjige(page, 1);
  const bookId = ids[0];
  const studentCtx = await browser.newContext();
  const student = await studentCtx.newPage();
  let barcode: string | null = null;
  let reservationId: string | null = null;

  try {
    const copies = await page.request.get(`/api/bibliotekar/izdavanje?bookId=${bookId}`);
    expect(copies.ok()).toBeTruthy();
    barcode = ((await copies.json()) as { copies: Array<{ barcode: string }> }).copies[0]?.barcode;
    expect(barcode).toBeTruthy();

    // Bibliotekar izdaje primerak drugom učeniku; knjiga je time zauzeta.
    const issue = await page.request.post("/api/loans", {
      data: { memberNumber: "UC-0002", barcode },
    });
    expect(issue.status()).toBe(201);

    await prijaviSe(student, PRVI);
    const prva = await student.request.post("/api/reservations", { data: { bookId } });
    expect(prva.status()).toBe(201);
    const duplikat = await student.request.post("/api/reservations", { data: { bookId } });
    expect(duplikat.status()).toBe(409);

    const red = (await mojeRezervacije(student)).find(
      (r) => r.reservation.bookId === bookId && r.reservation.status === "waiting",
    );
    expect(red).toBeDefined();
    reservationId = red!.reservation.id;

    const otkaz = await student.request.delete(`/api/reservations/${reservationId}`);
    expect(otkaz.ok()).toBeTruthy();
    reservationId = null;
    const zatvorena = (await mojeRezervacije(student)).find(
      (r) => r.reservation.id === red!.reservation.id,
    );
    expect(zatvorena?.reservation.status).toBe("cancelled");
    expect(zatvorena?.reservation.closedAt).toBeTruthy();

    // Nova rezervacija pre vraćanja mora da dobije primerak čim se knjiga vrati.
    const druga = await student.request.post("/api/reservations", { data: { bookId } });
    expect(druga.status()).toBe(201);
    const drugiRed = (await mojeRezervacije(student)).find(
      (r) => r.reservation.bookId === bookId && r.reservation.status === "waiting",
    );
    expect(drugiRed).toBeDefined();
    reservationId = drugiRed!.reservation.id;

    const vracanje = await page.request.post("/api/loans/return", { data: { barcode } });
    expect(vracanje.ok()).toBeTruthy();
    barcode = null;

    const spremna = (await mojeRezervacije(student)).find(
      (r) => r.reservation.id === reservationId,
    );
    expect(spremna?.reservation.status).toBe("ready");
    expect(spremna?.reservation.copyId).toBeTruthy();
    expect(spremna?.reservation.closedAt).toBeNull();
  } finally {
    if (barcode) {
      await page.request.post("/api/loans/return", { data: { barcode } });
    }
    if (reservationId) {
      await student.request.delete(`/api/reservations/${reservationId}`);
    }
    await studentCtx.close();
    for (const id of ids) {
      const res = await page.request.delete(`/api/books/${id}`, {
        data: { reason: "E2E cleanup" },
      });
      expect(res.ok()).toBeTruthy();
    }
  }
});
