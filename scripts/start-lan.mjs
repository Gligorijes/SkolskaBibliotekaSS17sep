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
import { existsSync } from "node:fs";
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

const nextBin = join(root, "node_modules", "next", "dist", "bin", "next");
if (!existsSync(nextBin)) {
  console.error("✗ Next.js nije instaliran. Pokreni `npm install` pa probaj ponovo.");
  process.exit(1);
}
if (!existsSync(join(root, ".next", "BUILD_ID"))) {
  console.error("✗ Nema produkcionog build-a. Pokreni `npm run build` pa probaj ponovo.");
  process.exit(1);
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

const child = spawn(process.execPath, [nextBin, "start", "--port", String(port)], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, LAN_DEMO: "1" },
});

const shutdown = (signal) => {
  if (!child.killed) child.kill(signal);
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
child.on("exit", (code) => process.exit(code ?? 0));
