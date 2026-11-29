/**
 * Privilegovana DB konekcija samo za održavanje (audit retencija).
 *
 * Aplikaciona rola `sb_app` namerno nema UPDATE/DELETE nad `audit_logs`.
 * Brisanje starih audit zapisa zato ide konekcijom migracione role
 * (`DATABASE_URL_MIGRATIONS`). Ako ta promenljiva nije dostupna, posao se
 * preskače uz jasnu poruku – audit se nikad ne briše neovlašćenom rolom.
 */
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type PrivilegedDb = PostgresJsDatabase<typeof schema>;

let client: ReturnType<typeof postgres> | null = null;
let database: PrivilegedDb | null = null;

export function getPrivilegedDb(): PrivilegedDb | null {
  const url = process.env.DATABASE_URL_MIGRATIONS;
  if (!url) return null;
  if (!database) {
    client = postgres(url, {
      max: 1,
      ssl:
        process.env.DB_SSL === "true" || process.env.DB_SSL === "1"
          ? { rejectUnauthorized: true }
          : undefined,
      connection: { application_name: "skolska-biblioteka-maintenance" },
    });
    database = drizzle(client, { schema });
  }
  return database;
}

export async function closePrivilegedDb(): Promise<void> {
  if (client) await client.end();
  client = null;
  database = null;
}
