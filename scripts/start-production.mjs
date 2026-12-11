/**
 * Pokreće produkcijski server sa ispravnim binding-om.
 *
 *   npm run start
 *
 * Uvek sluša na 127.0.0.1 (localhost): produkcioni sajt ide iza lokalnog
 * Caddy-ja (vidi deploy/Caddyfile.windows), koji je jedini koji sme da priča
 * sa aplikacijom. Direktno izlaganje na 0.0.0.0 bi zaobišlo TLS/zaglavlja
 * reverse proxy-ja.
 * TRUST_PROXY=1 u .env.local samo govori aplikaciji da sme da veruje
 * X-Forwarded-For koji Caddy na istom računaru prepisuje.
 *
 * Opcije:
 *   --port 3000  (default 3000)
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const args = process.argv.slice(2);
const portIndex = args.findIndex((a) => a === "--port" || a === "-p");
const port = Number(portIndex >= 0 ? args[portIndex + 1] : process.env.PORT) || 3000;

const standaloneServer = join(root, ".next", "standalone", "server.js");
if (!existsSync(standaloneServer)) {
  console.error("✗ Nema produkcionog build-a. Pokreni `npm run build` pa probaj ponovo.");
  process.exit(1);
}

// Proveri TRUST_PROXY iz .env.local
let trustProxy = false;
try {
  const raw = readFileSync(join(root, ".env.local"), "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (key === "TRUST_PROXY") {
      const value = trimmed.slice(trimmed.indexOf("=") + 1).trim();
      trustProxy = value === "1" || value.toLowerCase() === "true";
      break;
    }
  }
} catch {
  // .env.local može biti odsutan
}

// Iza lokalnog Caddy-ja aplikacija UVEK sluša samo na loopback — bez obzira na
// TRUST_PROXY (taj flag samo omogućava verovanje X-Forwarded-For, ne menja binding).
const hostname = "127.0.0.1";

console.log("");
console.log("  Školska biblioteka — Produkcijski režim");
console.log("  ────────────────────────────────────");
console.log(`  Lokalno:   http://${hostname}:${port} (samo iza Caddy-ja)`);
if (trustProxy) {
  console.log("  TRUST_PROXY=1 → X-Forwarded-For se tretira kao poverljiv (Caddy na istom računaru)");
} else {
  console.log("  TRUST_PROXY=0 → X-Forwarded-For se IGNORIŠE (preporuka: 1, jer Caddy lokalno prepisuje XFF)");
}
console.log("");
console.log("  Prekid: Ctrl+C");
console.log("");

// Učitaj .env.local ručno (standalone server ne čita env fajlove automatski).
const envFromFile = {};
try {
  const raw = readFileSync(join(root, ".env.local"), "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1).replace(/\\n/g, "\n").replace(/\\r/g, "\r");
    }
    envFromFile[key] = value;
  }
} catch {
  // .env.local može biti odsutan
}

const child = spawn(process.execPath, [standaloneServer], {
  cwd: join(root, ".next", "standalone"),
  stdio: "inherit",
  env: { ...process.env, ...envFromFile, PORT: String(port), HOSTNAME: hostname },
});

const shutdown = (signal) => {
  if (!child.killed) child.kill(signal);
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
child.on("exit", (code) => process.exit(code ?? 0));