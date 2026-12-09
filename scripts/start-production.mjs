/**
 * Pokreće produkcijski server sa ispravnim binding-om.
 *
 *   npm run start
 *
 * Podrazumevano sluša na 127.0.0.1 (localhost) za bezbednost.
 * Postavi TRUST_PROXY=1 u .env.local ako sajt ide iza reverse proxy-ja (Caddy/Nginx).
 *
 * Opcije:
 *   --port 3000  (default 3000)
 *   --hostname 127.0.0.1  (default 127.0.0.1, menjaj samo ako TRUST_PROXY=1)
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

const hostname = trustProxy ? "0.0.0.0" : "127.0.0.1";

console.log("");
console.log("  Školska biblioteka — Produkcijski režim");
console.log("  ────────────────────────────────────");
console.log(`  Lokalno:   http://${hostname}:${port}`);
if (trustProxy) {
  console.log("  TRUST_PROXY=1 → sluša na 0.0.0.0 (iza reverse proxy-ja)");
} else {
  console.log("  TRUST_PROXY=0 → sluša na 127.0.0.1 (samo lokalno)");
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