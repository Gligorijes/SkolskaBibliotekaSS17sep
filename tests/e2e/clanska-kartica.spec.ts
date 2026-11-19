import { expect, test } from "@playwright/test";
import { prijaviSe } from "./podaci";

/** Članska kartica: podaci, QR na beloj podlozi i PDF za štampu. */
test("članska kartica prikazuje podatke, QR i PDF za štampu", async ({ page }) => {
  await prijaviSe(page, "ucenik1@skola.ss17sep.edu.rs");
  await page.goto("/profil");

  const kartica = page.getByTestId("clanska-kartica");
  await expect(kartica).toBeVisible();
  await expect(kartica.getByRole("heading", { name: "Članska kartica" })).toBeVisible();

  const broj = (await kartica.getByTestId("clanski-broj").innerText()).trim();
  expect(broj.length).toBeGreaterThan(0);

  const qr = kartica.getByRole("img", { name: `QR kod članske karte ${broj}` });
  await expect(qr).toBeVisible();
  await expect(qr.locator("..")).toHaveClass(/bg-white/);

  const pdfLink = kartica.getByRole("link", { name: /Štampaj karticu/ });
  await expect(pdfLink).toHaveAttribute("target", "_blank");

  const response = await page.request.get("/api/member-card/pdf");
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["content-type"]).toContain("application/pdf");
  const pdf = await response.body();
  expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
});
