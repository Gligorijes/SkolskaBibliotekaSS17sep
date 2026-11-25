import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { prijaviSe } from "./podaci";

type AxeResult = {
  violations: Array<{
    id: string;
    impact?: string;
    nodes: Array<{ target: Array<string | string[]> }>;
  }>;
};

type AxeApi = {
  run: (context: unknown, options: unknown) => Promise<AxeResult>;
};

declare global {
  interface Window {
    axe?: AxeApi;
  }
}

const axePath = path.resolve(process.cwd(), "node_modules", "axe-core", "axe.min.js");
const axeSource = readFileSync(axePath, "utf8");

/**
 * CSP ostaje uključen (produkcijsko ponašanje). Axe se učitava kao obična
 * istoporeklosna skripta, koju `script-src 'self'` već dozvoljava.
 */
async function loadAxe(page: import("@playwright/test").Page) {
  await page.route("**/__axe.js", (route) =>
    route.fulfill({ status: 200, contentType: "application/javascript", body: axeSource }),
  );
}

test("javne stranice nemaju ozbiljne axe povrede", async ({ page }) => {
  await loadAxe(page);

  for (const url of ["/", "/katalog", "/prijava", "/o-biblioteci"]) {
    await page.goto(url);
    await page.addScriptTag({ url: "/__axe.js" });
    const result = await page.evaluate(async () => {
      if (!window.axe) throw new Error("axe nije učitan");
      return window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      });
    });

    const serious = result.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => `${url} → ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
    expect(serious).toEqual([]);
  }
});

test("lako korišćenje radi na 320px bez horizontalnog preliva", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");

  await page.getByRole("button", { name: "Uključi lako korišćenje" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-comfort", "on");
  await expect(page.getByRole("button", { name: "Isključi lako korišćenje" })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "Isključi lako korišćenje" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-comfort", "off");
});

test("health endpoint javlja status i request ID", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["x-request-id"]).toBeTruthy();
  const body = await response.json();
  expect(body.status).toBe("ok");
  expect(body.service).toBe("skolska-biblioteka");
});

test("sačuvani filteri se mogu vratiti jednim klikom", async ({ page }) => {
  await page.goto("/katalog?available=true&sort=title");
  await page.getByRole("button", { name: "Sačuvaj ove filtere" }).click();
  await page.goto("/katalog");
  await page.getByRole("button", { name: "Vrati sačuvane filtere" }).click();
  await expect(page).toHaveURL(/available=true/);
  await expect(page).toHaveURL(/sort=title/);
});

test("neprijavljeni korisnik je preusmeren sa uputstva", async ({ page }) => {
  await page.goto("/bibliotekar/pomoc");
  await expect(page).toHaveURL(/prijava/);
});

test("ikona pomoći u zaglavlju vodi bibliotekara do uputstva", async ({ page }) => {
  await prijaviSe(page, "bibliotekar@biblioteka.ss17sep.edu.rs");

  const help = page.getByRole("link", { name: /Uputstvo za bibliotekara/ });
  await expect(help).toBeVisible();
  await help.click();

  await expect(page).toHaveURL(/\/bibliotekar\/pomoc/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Pomoć bibliotekaru");
});
