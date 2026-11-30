import { expect, test, type APIRequestContext, type Browser } from "@playwright/test";
import { authenticator } from "otplib";
import { TEST_PASSWORD, prijaviSe } from "./podaci";

/**
 * Test koristi poslednjeg seedovanog učenika, ne osoblje. Po završetku se 2FA
 * isključuje istim tokom (step-up TOTP kodom), pa nalog ostaje tačno onakav
 * kakav je bio pre testa.
 */
const KORISNIK = "ucenik30@skola.ss17sep.edu.rs";
const EMAIL = KORISNIK;

function codeFrom(otpauthUrl: string): string {
  const secret = new URL(otpauthUrl).searchParams.get("secret");
  expect(secret, "TOTP tajna mora biti u otpauth URL-u").toBeTruthy();
  return authenticator.generate(secret!);
}

async function stepUp(request: APIRequestContext, operation: string, totp?: string) {
  const res = await request.post("/api/auth/step-up", {
    data: { ...(totp ? { totp } : { password: TEST_PASSWORD }), operation },
  });
  expect(res.ok(), `step-up ${operation} nije uspeo`).toBeTruthy();
}

/** Vraća svešćen TOTP kod i isključuje 2FA u zasebnom kontekstu. */
async function vratiNaPrvobitno(browser: Browser, otpauthUrl: string | null) {
  if (!otpauthUrl) return;
  const ctx = await browser.newContext();
  try {
    const login = await ctx.request.post("/api/auth/login", {
      data: { email: EMAIL, password: TEST_PASSWORD, totp: codeFrom(otpauthUrl) },
    });
    if (!login.ok()) {
      throw new Error(`Prijava za čišćenje nije uspela: ${login.status()} ${await login.text()}`);
    }
    await stepUp(ctx.request, "2fa.disable", codeFrom(otpauthUrl));
    const disable = await ctx.request.post("/api/auth/2fa/disable");
    expect(disable.ok()).toBeTruthy();
  } finally {
    await ctx.close();
  }
}

test("2FA: potvrda je jednokratna, prijava bez koda ne uspeva", async ({ page, browser }) => {
  test.setTimeout(120_000);
  let otpauthUrl: string | null = null;

  try {
    await prijaviSe(page, EMAIL);

    await stepUp(page.request, "2fa.setup");
    const setup = await page.request.post("/api/auth/2fa/setup");
    expect(setup.status()).toBe(200);
    const data = (await setup.json()) as { otpauthUrl: string; backupCodes: string[] };
    otpauthUrl = data.otpauthUrl;
    expect(data.backupCodes).toHaveLength(8);

    // Ista potvrda ne sme da otvori podešavanje dvaput, niti da potvrdi drugu operaciju.
    const replay = await page.request.post("/api/auth/2fa/setup");
    expect(replay.status()).toBe(403);
    const wrongOperation = await page.request.post("/api/auth/2fa/confirm", {
      data: { code: codeFrom(otpauthUrl) },
    });
    expect(wrongOperation.status()).toBe(403);

    await stepUp(page.request, "2fa.confirm");
    const confirm = await page.request.post("/api/auth/2fa/confirm", {
      data: { code: codeFrom(otpauthUrl) },
    });
    expect(confirm.ok()).toBeTruthy();
    expect((await confirm.json()).reauthRequired).toBe(true);

    // Sve sesije su obustavljene: lozinka sama više ne otvara nalog.
    const ctx = await browser.newContext();
    try {
      const onlyPassword = await ctx.request.post("/api/auth/login", {
        data: { email: EMAIL, password: TEST_PASSWORD },
      });
      expect(onlyPassword.status()).toBe(200);
      expect((await onlyPassword.json()).twoFactorRequired).toBe(true);

      const stranica = await ctx.newPage();
      await stranica.goto("/prijava");
      await stranica.getByLabel("Email", { exact: true }).fill(EMAIL);
      await stranica.getByLabel("Lozinka", { exact: true }).fill(TEST_PASSWORD);
      await stranica.getByRole("button", { name: /prijavi se/i }).click();
      await expect(stranica.getByText(/Kod iz aplikacije/i)).toBeVisible();
      await stranica.getByLabel(/Kod iz aplikacije/i).fill(codeFrom(otpauthUrl));
      await stranica.getByRole("button", { name: /prijavi se/i }).click();
      await expect(stranica).not.toHaveURL(/\/prijava/);
    } finally {
      await ctx.close();
    }
  } finally {
    await vratiNaPrvobitno(browser, otpauthUrl);
  }
});
