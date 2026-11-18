/** Pokreće migracije. Koristi se sa posebnim (DDL) korisnikom baze. */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL_MIGRATIONS ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL_MIGRATIONS nije podešen.");

const sql = postgres(url, { max: 1 });
const db = drizzle(sql);

async function main() {
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("✓ Migracije su uspešno primenjene.");
  await sql.end();
}

main().catch(async (err) => {
  console.error("✗ Greška pri migraciji:", err);
  await sql.end();
  process.exit(1);
});
