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
// a greška se prijavljuje tek kada aplikacija stvarno pokuša da čita bazu.
const client = postgres(connectionString || "postgres://localhost:5432/postgres", {
  max: process.env.NODE_ENV === "production" ? 10 : 5,
  ssl:
    process.env.DB_SSL === "true" || process.env.DB_SSL === "1"
      ? { rejectUnauthorized: true }
      : undefined,
  connection: { application_name: "skolska-biblioteka" },
});

const database = drizzle(client, { schema });

let missingUrlReported = false;

/**
 * Lenji `db`: ranije je modul bacao grešku pri importu, zbog čega je
 * `next build` padao na `/_not-found` čim `DATABASE_URL` nije postavljen.
 * Sada se jasna poruka ispiše pri prvom stvarnom pristupu bazi.
 */
export const db: Database = new Proxy(database, {
  get(target, property) {
    if (!connectionString && !missingUrlReported) {
      missingUrlReported = true;
      console.error(
        "DATABASE_URL nije podešen. Proveri .env fajl – upiti ka bazi neće raditi.",
      );
    }
    const value = Reflect.get(target, property, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});

export { client };
