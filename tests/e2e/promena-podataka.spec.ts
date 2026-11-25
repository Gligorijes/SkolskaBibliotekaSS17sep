import { expect, test, type Browser, type Page } from "@playwright/test";
import { TEST_PASSWORD, prijaviSe } from "./podaci";

const UCENIK = "ucenik1@skola.ss17sep.edu.rs";
const BIBLIOTEKAR = "bibliotekar@biblioteka.ss17sep.edu.rs";

/** Step-up preko API-ja (koristi se za cleanup odluke). */
async function potvrdiIdentitet(page: Page) {
  const res = await page.request.post("/api/auth/step-up", {
    data: { password: TEST_PASSWORD },
  });
  expect(res.ok()).toBeTruthy();
}

/**
 * Odbija sve zaostale zahteve učenika iz prethodnih (možda prekinutih) runova.
 * Step-up je jednokratan pa se obnavlja pre svake odluke.
 */
async function odbijiZaostale(browser: Browser) {
  const ctx = await browser.newContext();
  try {
    const page = await ctx.newPage();
    await prijaviSe(page, BIBLIOTEKAR);
    const res = await page.request.get("/api/bibliotekar/profile-requests");
    expect(res.ok()).toBeTruthy();
    const items = (await res.json()).items as Array<{
      request: { id: string; status: string };
      user: { email: string };
    }>;
    const zaostali = items.filter(
      (i) => i.request.status === "pending" && i.user.email === UCENIK,
    );
    for (const item of zaostali) {
      await potvrdiIdentitet(page);
      const decision = await page.request.patch("/api/bibliotekar/profile-requests", {
        data: { id: item.request.id, decision: "rejected", decisionNote: "E2E cleanup" },
      });
      expect(decision.ok()).toBeTruthy();
    }
  } finally {
    await ctx.close();
  }
}

/**
 * Kontrolisana promena ličnih podataka:
 * učenik šalje zahtev, izmena stupa na snagu tek po odobrenju bibliotekara.
 */
test("zahtev za izmenu podataka čeka odobrenje bibliotekara", async ({ page, browser }) => {
  await odbijiZaostale(browser);

  await prijaviSe(page, UCENIK);
  await page.goto("/profil");

  const forma = page.getByTestId("profile-change-form");
  const odeljenjeInput = forma.getByLabel("Odeljenje", { exact: true });
  const original = {
    firstName: (await forma.getByLabel("Ime", { exact: true }).inputValue()).trim(),
    lastName: (await forma.getByLabel("Prezime", { exact: true }).inputValue()).trim(),
    grade: (await forma.getByLabel("Razred", { exact: true }).inputValue()) || null,
    department: (await odeljenjeInput.inputValue()).trim(),
  };
  const novoOdeljenje = `E2E-${Date.now().toString().slice(-6)}`;

  const librarianContext = await browser.newContext();
  try {
    // 1. Učenik podnosi zahtev.
    await odeljenjeInput.fill(novoOdeljenje);
    const dugme = forma.getByRole("button", { name: /pošalji zahtev za izmenu/i });
    await expect(dugme).toBeEnabled();
    await dugme.click();

    // 2. Zahtev je evidentiran, ali podaci još nisu promenjeni. Submit reloaduje
    // stranicu, pa sačekaj da se forma ponovo inicijalizuje iz profila.
    await expect(page.getByText("Na čekanju").first()).toBeVisible({ timeout: 15000 });
    await expect.poll(async () => (await odeljenjeInput.inputValue()).trim()).toBe(original.department);

    const moji = await page.request.get("/api/profile/change-request");
    expect(moji.ok()).toBeTruthy();
    const items = (await moji.json()).items as Array<{
      id: string;
      status: string;
      changes: Record<string, unknown>;
    }>;
    const zahtev = items.find((i) => i.changes.department === novoOdeljenje);
    expect(zahtev).toBeDefined();
    expect(zahtev!.status).toBe("pending");

    // 3. Bibliotekar vidi zahtev i odobrava ga uz ponovnu potvrdu identiteta.
    const librarianPage = await librarianContext.newPage();
    await prijaviSe(librarianPage, BIBLIOTEKAR);
    await librarianPage.goto("/bibliotekar/zahtevi");

    const red = librarianPage.locator("li").filter({ hasText: novoOdeljenje }).first();
    await expect(red).toBeVisible();
    await red.getByRole("button", { name: /odobri izmenu/i }).click();

    await expect(
      librarianPage.getByRole("heading", { name: /ponovna potvrda identiteta/i }),
    ).toBeVisible();
    await librarianPage.getByLabel("Lozinka", { exact: true }).fill(TEST_PASSWORD);
    await librarianPage.getByRole("button", { name: /^potvrdi$/i }).click();

    // Red se seli u „Prethodne odluke" i više nema dugme za odobrenje.
    await expect(red.getByRole("button", { name: /odobri izmenu/i })).toHaveCount(0, { timeout: 15000 });
    await expect(red.getByText("Odobren")).toBeVisible();

    // 4. Učenik vidi odobrenje i izmenjene podatke.
    await page.reload();
    await expect(page.getByText("Odobren").first()).toBeVisible();
    const azurirano = page.getByTestId("profile-change-form").getByLabel("Odeljenje", { exact: true });
    expect((await azurirano.inputValue()).trim()).toBe(novoOdeljenje);

    // 5. Cleanup: originalne vrednosti se vraćaju kroz isti tok odobrenja.
    const restore = await page.request.post("/api/profile/change-request", {
      data: {
        firstName: original.firstName,
        lastName: original.lastName,
        grade: original.grade === null ? null : Number(original.grade),
        department: original.department || null,
        note: "E2E cleanup",
      },
    });
    expect(restore.ok()).toBeTruthy();
    const restoreId = (await restore.json()).id as string;

    await potvrdiIdentitet(librarianPage);
    const cleanup = await librarianPage.request.patch("/api/bibliotekar/profile-requests", {
      data: { id: restoreId, decision: "approved", decisionNote: "E2E cleanup" },
    });
    expect(cleanup.ok()).toBeTruthy();

    await page.reload();
    const konacno = page.getByTestId("profile-change-form").getByLabel("Odeljenje", { exact: true });
    expect((await konacno.inputValue()).trim()).toBe(original.department);
  } finally {
    await librarianContext.close();
    await odbijiZaostale(browser);
  }
});
