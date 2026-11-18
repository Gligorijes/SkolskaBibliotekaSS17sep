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

/**
 * Nova tabela nastala migracijom ne dobija uvek prava preko ranije
 * podešenih DEFAULT PRIVILEGES (zavisi od role koja je kreirala šemu).
 * Zato posle svake migracije eksplicitno dodeljujemo prava aplikacionoj roli.
 * `audit_logs` ostaje neizmenjiv (bez UPDATE/DELETE).
 */
async function grantAppPrivileges() {
  if (!/^[a-z_][a-z0-9_]*$/.test(APP_ROLE)) {
    throw new Error(`Neispravan APP_DB_ROLE: ${APP_ROLE}`);
  }
  await sql.unsafe(`GRANT USAGE ON SCHEMA public TO ${APP_ROLE};`);
  await sql.unsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${APP_ROLE};`);
  await sql.unsafe(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${APP_ROLE};`);
  await sql.unsafe(
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${APP_ROLE};`,
  );
  await sql.unsafe(
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${APP_ROLE};`,
  );
  await sql.unsafe(
    `DO $$ BEGIN IF to_regclass('public.audit_logs') IS NOT NULL THEN REVOKE UPDATE, DELETE ON public.audit_logs FROM ${APP_ROLE}; END IF; END $$;`,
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
