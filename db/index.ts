/**
 * Drizzle klijent. Koristi `postgres.js` driver.
 * VAŽNO: aplikacioni korisnik baze nema DDL prava; migracije se pokreću
 * posebnim nalogom (`db/migrate.ts`). Vidi deploy/README.
 */
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

const connectionString = process.env.DATABASE_URL?.trim();

// `postgres.js` se povezuje tek na prvi upit, pa samo kreiranje klijenta ne
// dira bazu. Zato `next build` može da prođe i bez `DATABASE_URL` (CI, Vercel),
// a greška se baca tek kada aplikacija stvarno pokuša da pristupi bazi.
const sslEnabled =
  process.env.DB_SSL === "true" || process.env.DB_SSL === "1";

const client = postgres(connectionString ?? "postgres://localhost:5432/postgres", {
  max: process.env.NODE_ENV === "production" ? 10 : 5,
  // "require" šifrira vezu; Supabase pooler sertifikat ne prolazi uvek kroz
  // sistemski trust store, pa ne forsiramo rejectUnauthorized.
  ...(sslEnabled ? { ssl: "require" as const } : {}),
  connection: { application_name: "skolska-biblioteka" },
});

const database = drizzle(client, { schema });

/**
 * Lenji `db`: modul se sme uvoziti i bez `DATABASE_URL` (tako `next build` radi),
 * ali PRVI stvarni pristup bazi baca grešku. Nema više tihe fallback adrese
 * `postgres://localhost:5432/postgres` — u produkciji bi to tiho gađalo pogrešnu
 * (lokalnu) bazu bez SSL-a. U produkciji ionako izlazi ranije: instrumentation.ts.
 */
export const db: Database = new Proxy(database, {
  get(target, property) {
    if (!connectionString) {
      throw new Error(
        "DATABASE_URL nije podešen. Postavi ga u .env / produkcionim tajnama — aplikacija odbija da se poveže na podrazumevanu localhost bazu.",
      );
    }
    const value = Reflect.get(target, property, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});

export { client };
