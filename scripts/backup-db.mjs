/**
 * Pravi logičku rezervnu kopiju baze (pg_dump -Fc) pre uvoza ili većih izmena.
 *
 *   npm.cmd run db:backup
 *   npm.cmd run db:backup -- C:\Users\Admin\backup.dump
 *
 * Čita samo lokalni .env.local; tajne se ne ispisuju i ne commituju.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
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

const candidates = [
  process.env.PG_DUMP,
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

const stamp = new Date().toISOString().slice(0, 10);
const output = process.argv[2]
  ? resolve(process.argv[2])
  : join(root, "backups", `backup_${stamp}.dump`);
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

console.log(`Rezervna kopija je gotova: ${output}`);
