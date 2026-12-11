/**
 * Verifikuje da osoblje bez 2FA može da pokrene obavezno uključivanje 2FA
 * u produkcijskom režimu (ALLOW_STAFF_WITHOUT_2FA=0), ali da ostali API-i
 * i dalje ostaju blokirani dok 2FA nije uključena.
 *
 * Koristi se u CI-u posle seed-a i build-a; ne menja naloge bibliotekara/admina.
 */
import { spawn } from "node:child_process";
import { join } from "node:path";
import { readFileSync } from "node:fs";

const root = process.cwd();
const port = process.env.STAFF_2FA_PORT ?? "3100";
const base = `http://127.0.0.1:${port}`;
const email = process.env.STAFF_2FA_EMAIL ?? "bibliotekar@biblioteka.ss17sep.edu.rs";
const password = process.env.SEED_PASSWORD ?? "Biblioteka2026!";

// Učitaj .env.local da bi standalone server imao JWT ključeve
let envFromFile = {};
try {
  const content = readFileSync(join(root, ".env.local"), "utf8");
  for (const line of content.split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) {
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      envFromFile[m[1]] = val;
    }
  }
} catch {
  console.warn("⚠ .env.local nije pronađen, koristi se process.env");
}

// Next.js standalone server koristi PORT env var, ne -p flag
const child = spawn(
  process.execPath,
  [join(root, ".next", "standalone", "server.js")],
  {
    cwd: root,
    // LAN_DEMO=1 dozvoljava testiranje produkcijskog defaulta bez SMTP kredencijala
    // Prosledi JWT ključeve iz .env.local + PORT
    env: {
      ...process.env,
      ...envFromFile,
      ALLOW_STAFF_WITHOUT_2FA: "0",
      LAN_DEMO: "1",
      NODE_ENV: "development",
      PORT: port,
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let serverOutput = "";
for (const stream of [child.stdout, child.stderr]) {
  stream?.on("data", (chunk) => {
    serverOutput = (serverOutput + chunk.toString()).slice(-4000);
  });
}

function fail(message) {
  console.error(message);
  if (serverOutput.trim()) console.error(serverOutput.trim());
  process.exitCode = 1;
}

async function waitForHealth() {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`Server je prekinuto (code ${child.exitCode}).`);
    try {
      const response = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch {
      // Server se još pokreće.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Server nije postao zdrav u roku od 120 s.");
}

async function cookieHeader(response) {
  const cookies = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [];
  if (!cookies.length) throw new Error("Prijava nije vratila kolačiće.");
  return cookies.map((value) => value.split(";")[0]).join("; ");
}

try {
  await waitForHealth();

  const login = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Origin": base },
    body: JSON.stringify({ email, password }),
  });
  if (!login.ok) {
    const body = await login.text();
    throw new Error(`Prijava bibliotekara nije uspela (${login.status}): ${body}`);
  }
  const cookie = await cookieHeader(login);

  const page = await fetch(`${base}/dvofaktorska`, { headers: { Cookie: cookie, "Origin": base } });
  const html = await page.text();
  if (!page.ok) throw new Error(`/dvofaktorska vraća ${page.status} umesto stranice za uključivanje 2FA.`);
  if (html.includes("Prijavite se da biste upravljali")) {
    throw new Error("/dvofaktorska odbija bibliotekara koji još nema 2FA.");
  }
  if (!html.includes("Pokreni podešavanje")) {
    throw new Error("/dvofaktorska ne prikazuje obrazac za pokretanje 2FA.");
  }

  const stepUp = await fetch(`${base}/api/auth/step-up`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie, "Origin": base },
    body: JSON.stringify({ password, operation: "2fa.setup" }),
  });
  if (!stepUp.ok) {
    const body = await stepUp.text();
    throw new Error(`Step-up za uključivanje 2FA nije uspeo (${stepUp.status}): ${body}`);
  }

  const normalApi = await fetch(`${base}/api/bibliotekar/izdavanje`, { headers: { Cookie: cookie, "Origin": base } });
  if (normalApi.status !== 403) {
    throw new Error(`API bez 2FA vraća ${normalApi.status}, očekivano 403.`);
  }

  console.log("Produkcijski default: bibliotekar može da uključi 2FA, drugi API ostaje blokiran.");
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
} finally {
  child.kill("SIGTERM");
}
