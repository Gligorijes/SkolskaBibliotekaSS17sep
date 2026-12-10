import { expect, test, type Page } from "@playwright/test";
import { prijaviSe } from "./podaci";

const BIBLIOTEKAR = "bibliotekar@biblioteka.ss17sep.edu.rs";
const ADMIN = "admin@biblioteka.ss17sep.edu.rs";
const UCENIK = "ucenik1@skola.ss17sep.edu.rs";

/** Pismo je podrazumevano ćirilica; testovi traže latinične labele. */
async function postaviLatinicu(page: Page) {
  await page.goto("/");
  await page.context().addCookies([{ name: "sb_script", value: "latin", url: new URL(page.url()).origin }]);
}

test("bibliotekar vidi rad i javni deo, ne vidi administraciju", async ({ page }) => {
  await postaviLatinicu(page);
  await prijaviSe(page, BIBLIOTEKAR);
  await page.goto("/bibliotekar");

  const nav = page.getByRole("navigation", { name: "Navigacija osoblja" });
  await expect(nav).toBeVisible();

  await expect(nav.getByRole("link", { name: "Panel" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: /Kašnjenja/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Knjige i fond" })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Početna/ })).toBeVisible();

  await expect(nav.getByText("Administracija", { exact: true })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Admin panel" })).toHaveCount(0);
});

test("administrator vidi i bibliotekarski i admin deo", async ({ page }) => {
  await postaviLatinicu(page);
  await prijaviSe(page, ADMIN);
  await page.goto("/admin");

  const nav = page.getByRole("navigation", { name: "Navigacija osoblja" });
  await expect(nav).toBeVisible();
  await expect(nav.getByText("Administracija", { exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Admin panel" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Knjige i fond" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Audit log" })).toBeVisible();
});

test("učenik nema levu navigaciju i dobija pristupnicu", async ({ page }) => {
  await postaviLatinicu(page);
  await prijaviSe(page, UCENIK);
  await page.goto("/bibliotekar");

  await expect(page.getByRole("navigation", { name: "Navigacija osoblja" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Pristup je dozvoljen bibliotekaru i administratoru.");

  const res = await page.request.get("/api/staff/badges");
  expect(res.status()).toBe(403);
});

test("bedževi traže prijavu", async ({ request }) => {
  const res = await request.get("/api/staff/badges");
  expect(res.status()).toBe(401);
});

test("gornja navigacija ostaje i na staff stranicama", async ({ page }) => {
  await postaviLatinicu(page);
  await prijaviSe(page, BIBLIOTEKAR);

  await page.goto("/katalog");
  await expect(page.getByRole("navigation", { name: "Glavna navigacija" })).toBeVisible();

  await page.goto("/bibliotekar");
  await expect(page.getByRole("navigation", { name: "Glavna navigacija" })).toBeVisible();
});

test("na telefonu se leva traka otvara kao drawer i vraća fokus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await postaviLatinicu(page);
  await prijaviSe(page, BIBLIOTEKAR);
  await page.goto("/bibliotekar");

  await expect(page.getByRole("navigation", { name: "Navigacija osoblja" })).toBeHidden();

  const trigger = page.getByRole("button", { name: "Meni" });
  await trigger.click();

  const drawer = page.getByRole("dialog", { name: "Meni osoblja" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("link", { name: /Kašnjenja/ })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("glavni sadržaj ima jedinstven skip-link cilj na panelu", async ({ page }) => {
  await postaviLatinicu(page);
  await prijaviSe(page, BIBLIOTEKAR);
  await page.goto("/bibliotekar/knjige");

  await expect(page.locator("#glavni-sadrzaj")).toHaveCount(1);
  await expect(page.getByRole("main")).not.toHaveAttribute("id", "glavni-sadrzaj");
});

test("bedževi vraćaju brojače za bibliotekara bez admin polja", async ({ page }) => {
  await postaviLatinicu(page);
  await prijaviSe(page, BIBLIOTEKAR);

  const res = await page.request.get("/api/staff/badges");
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as Record<string, number>;
  expect(typeof body.overdue).toBe("number");
  expect(typeof body.pendingProfileRequests).toBe("number");
  expect(body.openIncidents).toBeUndefined();
  expect(body.newDataRequests).toBeUndefined();
});
