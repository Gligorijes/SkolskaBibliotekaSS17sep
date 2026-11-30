import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { TEST_PASSWORD, prijaviSe } from "./podaci";

const BIBLIOTEKAR = "bibliotekar@biblioteka.ss17sep.edu.rs";
const UCENIK = "ucenik4@skola.ss17sep.edu.rs";

type BookRow = { id: string; title: string };

async function potvrdiIdentitet(request: APIRequestContext) {
  const res = await request.post("/api/auth/step-up", {
    data: { password: TEST_PASSWORD },
  });
  expect(res.ok()).toBeTruthy();
}

async function uvezi(page: Page, run: string, redniBroj: string) {
  const titl = `E2E undo ${run} knjiga ${redniBroj}`;
  const isbn = `978-86-E2E-${run}-${redniBroj}`;
  const csv = `naslov,autori,izdavac,godina,isbn\n${titl},E2E Autor,E2E Izdavac,2026,${isbn}\n`;
  await potvrdiIdentitet(page.request);
  const res = await page.request.post("/api/admin/import", {
    multipart: {
      file: { name: `e2e-${run}-${redniBroj}.csv`, mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") },
      mode: "commit",
    },
  });
  if (!res.ok()) throw new Error(`Uvoz ${redniBroj} nije uspeo: ${await res.text()}`);
  expect((await res.json()).inserted).toBe(1);
  return { title: titl, fileName: `e2e-${run}-${redniBroj}.csv` };
}

async function nadjiKnjigu(page: Page, title: string): Promise<BookRow> {
  const res = await page.request.get(`/api/books?q=${encodeURIComponent(title)}&limit=20`);
  expect(res.ok()).toBeTruthy();
  const items = ((await res.json()).items ?? []) as BookRow[];
  const book = items.find((b) => b.title === title);
  expect(book, `knjiga „${title}“ nije nađena`).toBeDefined();
  return book!;
}

async function nadjiSarzu(page: Page, fileName: string): Promise<string> {
  const res = await page.request.get("/api/admin/import?history=1");
  expect(res.ok()).toBeTruthy();
  const batches = ((await res.json()).batches ?? []) as Array<{
    id: string;
    fileName: string;
    undoneAt: string | null;
  }>;
  const batch = batches.find((b) => b.fileName === fileName && !b.undoneAt);
  expect(batch, `serija ${fileName} nije nađena`).toBeDefined();
  return batch!.id;
}

async function obrisiAkoPostoji(page: Page, id: string) {
  const existing = await page.request.get(`/api/books/${id}`);
  if (existing.status() === 200) {
    const del = await page.request.delete(`/api/books/${id}`, {
      data: { reason: "E2E cleanup" },
    });
    expect(del.ok()).toBeTruthy();
  }
}

/**
 * Poništavanje uvoza sme da obriše samo knjige bez rezervacija. `waiting`
 * rezervacija nema primerak, pa se ranije brisala tiho zajedno s knjigom.
 */
test("undo uvoza: rezervacija blokira brisanje, čista serija se poništava", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const run = Math.random().toString(36).slice(2, 8);
  const studentCtx = await browser.newContext();
  const student = await studentCtx.newPage();
  let blockedBookId: string | null = null;
  let cleanBookId: string | null = null;
  let reservationId: string | null = null;
  let cleanBatchId: string | null = null;

  try {
    await prijaviSe(page, BIBLIOTEKAR);
    await prijaviSe(student, UCENIK);

    // 1. Uvezena knjiga dobija rezervaciju bez primerka → undo mora da odbije.
    const blocked = await uvezi(page, run, "1");
    blockedBookId = (await nadjiKnjigu(page, blocked.title)).id;
    const reserved = await student.request.post("/api/reservations", {
      data: { bookId: blockedBookId },
    });
    expect(reserved.status()).toBe(201);
    const moje = await student.request.get("/api/reservations?limit=50");
    const red = ((await moje.json()).items ?? []).find(
      (r: { reservation: { bookId: string } }) => r.reservation.bookId === blockedBookId,
    );
    expect(red).toBeDefined();
    reservationId = red!.reservation.id;

    const blockedBatch = await nadjiSarzu(page, blocked.fileName);
    await potvrdiIdentitet(page.request);
    const odbijen = await page.request.post(`/api/admin/import/${blockedBatch}/undo`);
    expect(odbijen.status()).toBe(409);
    expect((await odbijen.json()).error).toContain("rezervacije");

    // 2. Serija bez rezervacija se poništava i uklanja uvezene knjige.
    const clean = await uvezi(page, run, "2");
    cleanBookId = (await nadjiKnjigu(page, clean.title)).id;
    cleanBatchId = await nadjiSarzu(page, clean.fileName);
    await potvrdiIdentitet(page.request);
    const undone = await page.request.post(`/api/admin/import/${cleanBatchId}/undo`);
    expect(undone.ok()).toBeTruthy();
    expect((await undone.json()).deleted).toBeGreaterThanOrEqual(1);
    cleanBatchId = null;
    const posle = await page.request.get(`/api/books/${cleanBookId}`);
    expect(posle.status()).toBe(404);
    cleanBookId = null;
  } finally {
    if (reservationId) {
      await student.request.delete(`/api/reservations/${reservationId}`);
    }
    if (cleanBatchId) {
      try {
        await potvrdiIdentitet(page.request);
        await page.request.post(`/api/admin/import/${cleanBatchId}/undo`);
      } catch {
        // Čišćenje je najbolji napor; knjiga se briše direktno ispod.
      }
    }
    if (cleanBookId) await obrisiAkoPostoji(page, cleanBookId);
    if (blockedBookId) await obrisiAkoPostoji(page, blockedBookId);
    await studentCtx.close();
  }
});
