/**
 * Pokreće produkcijski server u LAN demo režimu (za pregled sa telefona).
 *
 *   npm run start:lan
 *   npm run start:lan -- --port 3001
 *   npm run start:lan -- --qr        (ispis QR koda u terminalu)
 *
 * LAN_DEMO=1 isključuje `Secure`/`__Host-` kolačiće i `upgrade-insecure-requests`
 * samo za ovaj proces. Ne izlagati internetu i ne koristiti u produkciji.
 */
import { spawn } from "node:child_process";
import { networkInterfaces } from "node:os";
import { existsSync, cpSync, mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import QRCode from "qrcode";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const args = process.argv.slice(2);
const portIndex = args.findIndex((a) => a === "--port" || a === "-p");
const port = Number(portIndex >= 0 ? args[portIndex + 1] : process.env.PORT) || 3000;

const lanAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((net) => net && net.family === "IPv4" && !net.internal)
  .map((net) => net.address);

const standaloneServer = join(root, ".next", "standalone", "server.js");
if (!existsSync(standaloneServer)) {
  console.error("✗ Nema produkcionog build-a. Pokreni `npm run build` pa probaj ponovo.");
  process.exit(1);
}

// Standalone izlaz ne kopira static/public automatski — kopiramo ih za lokalni pregled.
const staticSrc = join(root, ".next", "static");
const staticDst = join(root, ".next", "standalone", ".next", "static");
if (existsSync(staticSrc) && !existsSync(staticDst)) {
  mkdirSync(join(root, ".next", "standalone", ".next"), { recursive: true });
  cpSync(staticSrc, staticDst, { recursive: true });
}
const publicSrc = join(root, "public");
const publicDst = join(root, ".next", "standalone", "public");
if (existsSync(publicSrc) && !existsSync(publicDst)) {
  cpSync(publicSrc, publicDst, { recursive: true });
}

console.log("");
console.log("  Školska biblioteka — LAN demo režim");
console.log("  ────────────────────────────────────");
console.log(`  Lokalno:   http://localhost:${port}`);
for (const address of lanAddresses) {
  console.log(`  Telefon:   http://${address}:${port}`);
}
if (lanAddresses.length === 0) {
  console.log("  Telefon:   nema aktivne LAN (Wi-Fi/Ethernet) adrese");
}
console.log("");
console.log("  LAN_DEMO=1 → kolačići bez Secure flag-a (samo za lokalnu demonstraciju)");
console.log("  Prekid: Ctrl+C");
console.log("");

if (lanAddresses.length > 0 && args.includes("--qr")) {
  const url = `http://${lanAddresses[0]}:${port}`;
  try {
    console.log(await QRCode.toString(url, { type: "terminal", small: true }));
    console.log(`  Skeniraj telefonom: ${url}`);
    console.log("");
  } catch {
    // QR je samo pomoć; ako ne uspe, URL je već ispisan.
  }
}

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
  // .env.local može biti odsutan; oslanjamo se na process.env.
}

const child = spawn(process.execPath, [standaloneServer], {
  cwd: join(root, ".next", "standalone"),
  stdio: "inherit",
  env: { ...process.env, ...envFromFile, LAN_DEMO: "1", PORT: String(port), HOSTNAME: "0.0.0.0" },
});

const shutdown = (signal) => {
  if (!child.killed) child.kill(signal);
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
child.on("exit", (code) => process.exit(code ?? 0));
