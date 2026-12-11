import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  // Bazni pool u dev režimu ima 5 konekcija; previše paralelnih radnika
  // izaziva povremena visanja pri upisima/čišćenju. CI koristi 2 radnika.
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "on-first-retry",
    locale: "sr-RS",
    timezoneId: "Europe/Belgrade",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Kad se koristi tuđi server (E2E_BASE_URL), Playwright ne pokreće sopstveni.
  // Inače uvek testiramo produkcijski build (`npm run build` pre E2E u CI-u).
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm start",
        url: "http://localhost:3000",
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        // Seedovani bibliotekar/admin nemaju 2FA. Flag važi SAMO za E2E server,
        // nikad za normalnu produkcijsku instalaciju.
        // Dummy SMTP za E2E (bez realnog servera) – produkcijski default (ALLOW_STAFF_WITHOUT_2FA=0)
        // traži SMTP kada je u produkcijskom režimu. Ovo je samo za CI E2E testiranje.
        // GitHub Actions env ne se ne prosleđuje automatski webServer-u, zato ih eksplicitno postavljamo.
        env: {
          ALLOW_STAFF_WITHOUT_2FA: "1",
          SMTP_HOST: process.env.SMTP_HOST ?? "localhost",
          SMTP_PORT: process.env.SMTP_PORT ?? "25",
          SMTP_USER: process.env.SMTP_USER ?? "test",
          SMTP_PASS: process.env.SMTP_PASS ?? "test",
        },
      },
});
