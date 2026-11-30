/** Pokreće migracije. Koristi se sa posebnim (DDL) korisnikom baze. */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL_MIGRATIONS ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL_MIGRATIONS nije podešen.");

const sql = postgres(url, { max: 1 });
const db = drizzle(sql);

/** Aplikaciona rola koja dobija DML prava (podrazumevano `sb_app`). */
const APP_ROLE = process.env.APP_DB_ROLE ?? "sb_app";
/** Rola koja izvodi DDL – DEFAULT PRIVILEGES se vezuju isključivo za nju. */
const MIGRATION_ROLE = process.env.MIGRATION_DB_ROLE ?? "sb_migrate";

/** Bezbedan identifikator – sva prava se dodeljuju eksplicitno po imenu. */
function ident(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) {
    throw new Error(`Neispravan DB identifikator: ${name}`);
  }
  return `"${name}"`;
}

/**
 * Posle migracije dodeljujemo DML aplikacionoj roli po tabeli (ne schema-wide
 * GRANT). DEFAULT PRIVILEGES se vezuju za rolu koja zaista izvodi DDL –
 * u standardnom podešavanju to je `sb_migrate`, nikad za rolu pozivaoca
 * proizvoljno. `audit_logs` ostaje append-only: INSERT/SELECT da, UPDATE/DELETE ne.
 */
async function grantAppPrivileges() {
  const app = ident(APP_ROLE);
  const migrationRole = ident(MIGRATION_ROLE);

  await sql.unsafe(`GRANT USAGE ON SCHEMA public TO ${app};`);

  // Eksplicitna prava za svaku tabelu koja postoji posle migracija.
  const tables = await sql<{ tableName: string }[]>`
    SELECT tablename AS "tableName" FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> 'audit_logs'
  `;
  for (const { tableName } of tables) {
    await sql.unsafe(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.${ident(tableName)} TO ${app};`,
    );
  }

  const [{ exists }] = await sql<{ exists: boolean }[]>`
    SELECT to_regclass('public.audit_logs') IS NOT NULL AS exists
  `;
  if (exists) {
    await sql.unsafe(`GRANT SELECT, INSERT ON TABLE public.audit_logs TO ${app};`);
    await sql.unsafe(`REVOKE UPDATE, DELETE ON TABLE public.audit_logs FROM ${app};`);
  }

  // UUID defaulti ne koriste sekvence, ali zadržavamo kompatibilnost ako se doda serial.
  const sequences = await sql<{ sequenceName: string }[]>`
    SELECT sequencename AS "sequenceName" FROM pg_sequences WHERE schemaname = 'public'
  `;
  for (const { sequenceName } of sequences) {
    await sql.unsafe(
      `GRANT USAGE, SELECT ON SEQUENCE public.${ident(sequenceName)} TO ${app};`,
    );
  }

  // Samo za buduće tabele koje kreira migraciona rola (sb_migrate u produkciji).
  await sql.unsafe(
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${migrationRole} IN SCHEMA public ` +
      `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${app};`,
  );
  await sql.unsafe(
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${migrationRole} IN SCHEMA public ` +
      `GRANT USAGE, SELECT ON SEQUENCES TO ${app};`,
  );
}

async function main() {
  await migrate(db, { migrationsFolder: "./drizzle" });
  await grantAppPrivileges();
  console.log(`✓ Migracije su uspešno primenjene (prava dodeljena roli ${APP_ROLE}).`);
  await sql.end();
}

main().catch(async (err) => {
  console.error("✗ Greška pri migraciji:", err);
  await sql.end();
  process.exit(1);
});
