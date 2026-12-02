/**
 * Pravi logičku rezervnu kopiju baze (pg_dump -Fc) pre uvoza ili većih izmena.
 *
 *   npm.cmd run db:backup
 *   npm.cmd run db:backup -- C:\Users\Admin\backup.dump
 *
 * Podrazumevana putanja: backups/backup_YYYY-MM-DD.dump (lokalno vreme).
 * Ako kopija za isti dan već postoji, dodaje se -HHMMSS (i po potrebi -N),
 * tako da se nikad ne prepiše postojeći fajl. Posle uspešne kopije brišu se
 * skriptom upravljani backup_*.dump i .sha256 fajlovi stariji od
 * BACKUP_RETENTION_DAYS (podrazumevano 35 dana). Fajlovi drugačijih imena
 * nisu predmet rotacije.
 *
 * Čita samo lokalni .env.local; tajne se ne ispisuju i ne commituju.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env.local");

if (!existsSync(envPath)) {
  console.error("Nedostaje .env.local. Kopirajte .env.example i popunite ga pre backup-a.");
  process.exit(1);
}

const env = readFileSync(envPath, "utf8");
function envValue(name) {
  const match = env.match(new RegExp(`^${name}=(.*)$`, "m"));
  return match ? match[1].trim().replace(/^["']|["']$/g, "") : "";
}

const url = envValue("DATABASE_URL_MIGRATIONS") || envValue("DATABASE_URL");
if (!url) {
  console.error("U .env.local nije definisan DATABASE_URL (ili DATABASE_URL_MIGRATIONS).");
  process.exit(1);
}

const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS ?? "35");
if (!Number.isInteger(retentionDays) || retentionDays < 1) {
  console.error("BACKUP_RETENTION_DAYS mora biti ceo broj veći od 0.");
  process.exit(1);
}

const candidates = [
  process.env.PG_DUMP,
  // Prenosivi rezim: pg_dump je u folderu projekta.
  join(root, "vendor", "pgsql", "bin", "pg_dump.exe"),
  "C:\\Program Files\\PostgreSQL\\17\\bin\\pg_dump.exe",
  "C:\\Program Files\\PostgreSQL\\16\\bin\\pg_dump.exe",
  "pg_dump",
].filter(Boolean);

let pgDump;
for (const candidate of candidates) {
  const probe = spawnSync(candidate, ["--version"], { encoding: "utf8" });
  if (!probe.error && probe.status === 0) {
    pgDump = candidate;
    break;
  }
}

if (!pgDump) {
  console.error("pg_dump nije pronađen. Dodajte ga u PATH ili postavite PG_DUMP.");
  process.exit(1);
}

const pad = (number) => String(number).padStart(2, "0");
const now = new Date();
const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

let output = process.argv[2]
  ? resolve(process.argv[2])
  : join(root, "backups", `backup_${day}.dump`);
if (existsSync(output)) {
  const base = output.replace(/\.dump$/i, "");
  output = `${base}-${time}.dump`;
  for (let attempt = 2; existsSync(output); attempt += 1) {
    output = `${base}-${time}-${attempt}.dump`;
  }
}
mkdirSync(dirname(output), { recursive: true });

const result = spawnSync(pgDump, ["-Fc", "--dbname", url, "--file", output], {
  encoding: "utf8",
  stdio: ["ignore", "ignore", "pipe"],
});

if (result.error || result.status !== 0) {
  console.error("Rezervna kopija nije uspela.");
  if (result.stderr?.trim()) console.error(result.stderr.trim());
  process.exit(1);
}

// Provera da je dump čitljiv (pg_restore --list) i SHA-256 otisak.
const pgRestore = pgDump.replace(/pg_dump(\.exe)?$/, "pg_restore$1");
const list = spawnSync(pgRestore, ["--list", output], { encoding: "utf8" });
if (list.error || list.status !== 0) {
  console.error("Rezervna kopija nije čitljiva pg_restore --list proverom.");
  process.exit(1);
}
const checksum = createHash("sha256").update(readFileSync(output)).digest("hex");
writeFileSync(`${output}.sha256`, `${checksum}  ${output}\n`);

// Rotacija: samo fajlovi koje je kreirala ova skripta, zajedno sa .sha256.
const managedBackup = /^backup_\d{4}-\d{2}-\d{2}(?:-\d{6}(?:-\d+)?)?\.dump(?:\.sha256)?$/;
const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
for (const name of readdirSync(dirname(output))) {
  if (!managedBackup.test(name)) continue;
  const path = join(dirname(output), name);
  const stats = statSync(path);
  if (stats.mtimeMs < cutoff) {
    unlinkSync(path);
    console.log(`Rotacija: uklonjen je stari fajl ${path}`);
  }
}

console.log(`Rezervna kopija je gotova: ${output}`);
console.log(`SHA-256: ${checksum}`);
