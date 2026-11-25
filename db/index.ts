/**
 * Drizzle klijent. Koristi `postgres.js` driver.
 * VAŽNO: aplikacioni korisnik baze nema DDL prava; migracije se pokreću
 * posebnim nalogom (`db/migrate.ts`). Vidi deploy/README.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString && process.env.NODE_ENV !== "test") {
  throw new Error("DATABASE_URL nije podešen. Proveri .env fajl.");
}

// Pool samo za server; u serverless okruženju koristiti max: 1
const client = postgres(connectionString ?? "postgres://localhost:5432/postgres", {
  max: process.env.NODE_ENV === "production" ? 10 : 5,
  ssl:
    process.env.DB_SSL === "true" || process.env.DB_SSL === "1"
      ? { rejectUnauthorized: true }
      : undefined,
  connection: { application_name: "skolska-biblioteka" },
});

export const db = drizzle(client, { schema });
export { client };
export type Database = typeof db;
