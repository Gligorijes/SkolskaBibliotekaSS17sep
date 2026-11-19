/**
 * Jednokratno pražnjenje fonda (kompletan reset).
 *
 *   npm run db:purge-books -- --force
 *
 * Traži `--force` kao zaštitu od slučajnog pokretanja. Briše knjige, primerke,
 * pozajmice, rezervacije, obaveznu lektiru i tagove. Korisnici, podešavanja i
 * audit log ostaju. Istu logiku koristi i UI akcija u administraciji fonda.
 */
import { asc, eq } from "drizzle-orm";
import { client, db } from "./index";
import { users } from "./schema";
import { purgeAllBooks } from "../services/fond";

async function main() {
  if (!process.argv.includes("--force")) {
    console.error(
      "Ovo je destruktivna operacija. Pokreni sa: npm run db:purge-books -- --force",
    );
    process.exit(1);
  }

  // Audit zapis mora imati stvarnog korisnika; uzimamo prvog administratora.
  const [actor] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.role, "admin"))
    .orderBy(asc(users.createdAt))
    .limit(1);
  if (!actor) throw new Error("Nema administratora u bazi – ne mogu da zapišem audit.");

  console.log(`→ Praznim fond (audit: ${actor.email})...`);
  const result = await purgeAllBooks(actor.id, null);
  console.log(`✓ Obrisano: ${JSON.stringify(result)}`);
  await client.end();
}

main().catch(async (err) => {
  console.error("✗ Greška pri pražnjenju fonda:", err);
  await client.end();
  process.exit(1);
});
