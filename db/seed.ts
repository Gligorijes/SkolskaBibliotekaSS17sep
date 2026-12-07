/**
 * Seed skripta sa probnim podacima.
 * Pokretanje: npm run db:seed
 *
 * SadrÅ¾i: 2 administratora (minimalno 2 po bezbednosnom zahtevu), 1 bibliotekara,
 * 2 nastavnika i 30 uÄenika iz sva 4 profila. Fond je prazan â€“ knjige unosi
 * bibliotekar ruÄno. Stari demo scenario (50 knjiga, pozajmice, rezervacije)
 * ukljuÄuje se sa SEED_DEMO_BOOKS=1.
 *
 * Å IFRE SU SAMO ZA TEST I MORAJU SE PROMENITI PRE PRODUKCIJE.
 *
 * Bezbednosna vrata: skripta briÅ¡e celu bazu. Pokretanje zahteva
 * ALLOW_DESTRUCTIVE_SEED=1 i SEED_PASSWORD (bar 12 znakova). Nikad je ne
 * pokretati nad stvarnim podacima.
 */
import { randomBytes } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import argon2 from "argon2";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import { searchKey } from "../lib/translit";
import { settings } from "./schema";

// Seed koristi migracioni nalog (TRUNCATE zahteva DDL prava).
const url = process.env.DATABASE_URL_MIGRATIONS ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL_MIGRATIONS nije podeÅ¡en.");
const client = postgres(url, { max: 1 });
const db = drizzle(client, { schema });

// Produkcija nikad ne sme da izbriÅ¡e i ponovo upiÅ¡e prave naloge, Äak ni ako
// su destruktivni flagovi sluÄajno postavljeni.
if ((process.env.NODE_ENV ?? "development") === "production") {
  throw new Error("Seed odbijen: destruktivni seed je zabranjen u produkciji.");
}
if (process.env.ALLOW_DESTRUCTIVE_SEED !== "1") {
  throw new Error(
    "Seed odbijen: postavite ALLOW_DESTRUCTIVE_SEED=1 samo u testnom okruÅ¾enju. Ova skripta briÅ¡e celu bazu.",
  );
}

/** Eksplicitna potvrda imena baze spreÄava brisanje pogreÅ¡ne instance. */
function databaseNameFromUrl(value: string): string {
  try {
    return decodeURIComponent(new URL(value).pathname.replace(/^\//, ""));
  } catch {
    return "";
  }
}
const targetDb = databaseNameFromUrl(url);
const confirmedDb = process.env.SEED_DB_NAME ?? process.env.PGDATABASE;
if (!targetDb || !confirmedDb || confirmedDb !== targetDb) {
  throw new Error(
    `Seed odbijen: potvrdi ime baze (${targetDb || "nepoznato"}) preko SEED_DB_NAME ili PGDATABASE.`,
  );
}

const TEST_PASSWORD = process.env.SEED_PASSWORD ?? "";
if (TEST_PASSWORD.length < 12) {
  throw new Error("Seed odbijen: SEED_PASSWORD mora imati bar 12 znakova i ne sme biti podrazumevana javna lozinka.");
}
// Drugi administrator mora imati sopstvenu lozinku; ako nije zadana, generiÅ¡e se
// nasumiÄna (testna) vrednost koja se ispisuje samo na kraju seed-a.
const SEED_ADMIN2_PASSWORD = process.env.SEED_ADMIN2_PASSWORD ?? randomBytes(24).toString("base64url");
if (SEED_ADMIN2_PASSWORD.length < 12) {
  throw new Error("Seed odbijen: SEED_ADMIN2_PASSWORD mora imati bar 12 znakova.");
}
if (SEED_ADMIN2_PASSWORD === TEST_PASSWORD) {
  throw new Error("Seed odbijen: administratori ne smeju deliti istu lozinku.");
}
// Podrazumevano je obavezna promena lozinke. CI postavlja 0 samo za stabilne E2E fixture.
const SEED_MUST_CHANGE = process.env.SEED_MUST_CHANGE_PASSWORD !== "0";

function pick<T>(arr: T[], i: number): T {
  return arr[i % arr.length];
}

async function main() {
  console.log("â†’ BriÅ¡em postojeÄ‡e probne podatke...");
  // Redosled: deca prvo.
  await client`TRUNCATE TABLE
    profile_access_logs, operation_snapshots, email_queue, email_templates,
    incidents, data_requests, profile_change_requests, audit_logs, purchase_suggestions, reservations,
    loans, required_readings, book_tags, book_copies, books, login_attempts,
    password_reset_tokens, sessions, two_factor_backup_codes, users,
    school_years, educational_profiles, settings RESTART IDENTITY CASCADE`;

  const passwordHash = await argon2.hash(TEST_PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  const admin2PasswordHash = await argon2.hash(SEED_ADMIN2_PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  console.log("â†’ Kreiram Å¡kolsku godinu i profile...");
  const [year] = await db
    .insert(schema.schoolYears)
    .values({
      label: "2026/2027",
      startDate: "2026-09-01",
      endDate: "2027-06-20",
      isActive: true,
    })
    .returning();

  const profileRows = await db
    .insert(schema.educationalProfiles)
    .values([
      { name: "ElektrotehniÄar raÄunara", field: "Elektrotehnika", durationYears: 4 },
      { name: "TehniÄar mehatronike", field: "Elektrotehnika", durationYears: 4 },
      { name: "Ekonomski tehniÄar", field: "Ekonomija", durationYears: 4 },
      { name: "Bravar-zavarivaÄ", field: "MaÅ¡instvo i obrada metala", durationYears: 3 },
    ])
    .returning();

  console.log("â†’ Kreiram zaposlene...");
  const staff = await db
    .insert(schema.users)
    .values([
      {
        email: "admin@biblioteka.ss17sep.edu.rs",
        passwordHash,
        firstName: "Admin",
        lastName: "Prvi",
        role: "admin",
        memberNumber: "ADM-0001",
        mustChangePassword: SEED_MUST_CHANGE,
        privacyNoticeAcceptedAt: new Date(),
        schoolYearId: year.id,
      },
      {
        email: "admin2@biblioteka.ss17sep.edu.rs",
        passwordHash: admin2PasswordHash,
        firstName: "Admin",
        lastName: "Drugi",
        role: "admin",
        memberNumber: "ADM-0002",
        mustChangePassword: SEED_MUST_CHANGE,
        privacyNoticeAcceptedAt: new Date(),
        schoolYearId: year.id,
      },
      {
        email: "bibliotekar@biblioteka.ss17sep.edu.rs",
        passwordHash,
        firstName: "Maja",
        lastName: "Bibliotekar",
        role: "librarian",
        memberNumber: "LIB-0001",
        mustChangePassword: SEED_MUST_CHANGE,
        privacyNoticeAcceptedAt: new Date(),
        schoolYearId: year.id,
      },
      {
        email: "nastavnik1@biblioteka.ss17sep.edu.rs",
        passwordHash,
        firstName: "Jovan",
        lastName: "Nastavnik",
        role: "teacher",
        memberNumber: "NAS-0001",
        mustChangePassword: SEED_MUST_CHANGE,
        privacyNoticeAcceptedAt: new Date(),
        schoolYearId: year.id,
      },
      {
        email: "nastavnik2@biblioteka.ss17sep.edu.rs",
        passwordHash,
        firstName: "Ana",
        lastName: "Nastavnik",
        role: "teacher",
        memberNumber: "NAS-0002",
        mustChangePassword: SEED_MUST_CHANGE,
        privacyNoticeAcceptedAt: new Date(),
        schoolYearId: year.id,
      },
    ])
    .returning();

  const librarian = staff.find((u) => u.role === "librarian")!;

  console.log("â†’ Kreiram 30 uÄenika...");
  const firstNames = [
    "Marko", "Ivana", "Petar", "Mila", "Luka", "Sofija", "Nikola", "Anja",
    "Stefan", "Teodora", "VukaÅ¡in", "Helena", "ÄorÄ‘e", "Marija", "Pavle",
    "Katarina", "Vasilije", "Nina", "Filip", "Dunja", "Mateja", "Rada",
    "DuÅ¡an", "Iris", "Ognjen", "Sara", "Relja", "Maja", "Toma", "Eva",
  ];
  const lastNames = [
    "PetroviÄ‡", "JovanoviÄ‡", "NikoliÄ‡", "MarkoviÄ‡", "ÄorÄ‘eviÄ‡", "ZdravkoviÄ‡",
    "StojanoviÄ‡", "MiliÄ‡", "RadiÄ‡", "IliÄ‡", "PopoviÄ‡", "LaziÄ‡", "JankoviÄ‡",
    "ObradoviÄ‡", "StankoviÄ‡", "MilenkoviÄ‡", "KovaÄeviÄ‡", "TomiÄ‡", "SaviÄ‡",
    "FilipoviÄ‡", "Å½ivkoviÄ‡", "MitroviÄ‡", "CvetkoviÄ‡", "ArsiÄ‡", "BlaÅ¾iÄ‡",
    "VukoviÄ‡", "DimitrijeviÄ‡", "RistiÄ‡", "TodoroviÄ‡", "VeljoviÄ‡",
  ];

  const studentValues = firstNames.map((fn, i) => {
    const profile = profileRows[i % profileRows.length];
    const grade = (i % 4) + 1;
    return {
      email: `ucenik${i + 1}@skola.ss17sep.edu.rs`,
      passwordHash,
      firstName: fn,
      lastName: lastNames[i],
      role: "student" as const,
      grade,
      department: `${["I", "II", "III", "IV"][grade - 1]}-${(i % 2) + 1}`,
      profileId: profile.id,
      schoolYearId: year.id,
      memberNumber: `UC-${String(i + 1).padStart(4, "0")}`,
      mustChangePassword: SEED_MUST_CHANGE,
      privacyNoticeAcceptedAt: new Date(),
      newBookEmailConsent: i % 3 === 0,
    };
  });
  const students = await db.insert(schema.users).values(studentValues).returning();

  // Fond se podrazumevano ne popunjava probnim knjigama â€“ bibliotekar ga unosi ruÄno.
  // SEED_DEMO_BOOKS=1 ukljuÄuje stari demo scenario (50 knjiga, pozajmice, rezervacije).
  if (process.env.SEED_DEMO_BOOKS === "1") {
  console.log("â†’ Kreiram 50 knjiga sa primeracima...");
  const authors = [
    "Ivo AndriÄ‡", "MeÅ¡a SelimoviÄ‡", "Dobrica Ä†osiÄ‡", "Mihailo LaliÄ‡",
    "Branko Ä†opiÄ‡", "Danilo KiÅ¡", "Aleksandar RankoviÄ‡", "Jovan DuÄiÄ‡",
  ];
  const categories = ["Roman", "PriÄa", "Poezija", "Drama", "Istorija", "Tehnika", "Ekonomija"];
  const bookTitles = [
    "Na Drini Ä‡uprija", "DerviÅ¡ i smrt", "Koreni", "Lelejska gora", "BaÅ¡ta, slatka baÅ¡ta",
    "Grobnik", "Bajka", "Sunce u zenitu", "Putovanje", "Zatvorena knjiga",
    "Most", "Pisma iz Italije", "Ratni dnevnik", "SebaÄ", "Hronika",
    "Zvezde i ljudi", "Plavi konj", "DeÄak i more", "Stari grad", "Kratke priÄe",
    "Osnove elektrotehnike", "Mehatronika u praksi", "RaÄunarske mreÅ¾e", "Ekonomija preduzeÄ‡a",
    "MenadÅ¾ment", "Osnove maÅ¡instva", "Zavarivanje", "TehniÄko crtanje", "Fizika za srednju Å¡kolu",
    "Hemija za srednju Å¡kolu", "Srpski jezik", "KnjiÅ¾evnost XX veka", "Istorija Srbije",
    "Geografija", "Biologija", "Matematika", "Engleski jezik", "NemaÄki jezik",
    "Sport i zdravlje", "Etika i ljudska prava", "Digitalna bezbednost", "Klimatske promene",
    "Umetnost kroz vekove", "Muzika", "Fotografija", "Kulinarstvo", "Vrtlarstvo",
    "Putopisi", "Antologija poezije", "Dramski tekstovi",
  ];

  const insertedBooks = [];
  for (let i = 0; i < bookTitles.length; i++) {
    const [book] = await db
      .insert(schema.books)
      .values({
        title: bookTitles[i],
        subtitle: i % 5 === 0 ? "Izabrano izdanje" : null,
        searchText: searchKey(`${bookTitles[i]} ${pick(authors, i)}`),
        authors: JSON.stringify([pick(authors, i)]),
        publisher: pick(["Prosveta", "Zavod za udÅ¾benike", "Rad", "Beogradski izdavaÄki zavod"], i),
        publishYear: 1990 + (i % 34),
        isbn: `978-86-${String(10000 + i).padStart(5, "0")}-${i % 10}`,
        udk: `82-${String(i).padStart(3, "0")}`,
        category: pick(categories, i),
        language: "srpski",
        pages: 120 + (i % 8) * 30,
        description: `Opis knjige "${bookTitles[i]}". Primerak za potrebe Å¡kolske biblioteke.`,
        coverUrl: null,
        tags: JSON.stringify(["biblioteka", pick(categories, i)]),
      })
      .returning();
    insertedBooks.push(book);

    const copyCount = (i % 3) + 1; // 1-3 primerka
    const copyValues = Array.from({ length: copyCount }, (_, j) => ({
      bookId: book.id,
      inventoryNumber: `INV-${String(i + 1).padStart(3, "0")}-${j + 1}`,
      barcode: `BAR${String(i + 1).padStart(4, "0")}${j + 1}`,
      status: "available" as const,
      acquiredAt: `2020-${String((i % 12) + 1).padStart(2, "0")}-15`,
    }));
    await db.insert(schema.bookCopies).values(copyValues);
  }

  console.log("â†’ Dodajem obaveznu lektiru...");
  await db.insert(schema.requiredReadings).values([
    { bookId: insertedBooks[0].id, grade: 1, profileId: null, schoolYearId: year.id },
    { bookId: insertedBooks[1].id, grade: 2, profileId: null, schoolYearId: year.id },
    { bookId: insertedBooks[2].id, grade: 3, profileId: null, schoolYearId: year.id },
    { bookId: insertedBooks[3].id, grade: 4, profileId: null, schoolYearId: year.id },
    { bookId: insertedBooks[20].id, grade: 1, profileId: profileRows[0].id, schoolYearId: year.id },
    { bookId: insertedBooks[24].id, grade: 2, profileId: profileRows[2].id, schoolYearId: year.id },
  ]);

  console.log("â†’ Kreiram pozajmice i kaÅ¡njenja...");
  const allCopies = await db.select().from(schema.bookCopies);
  const now = new Date();
  const day = 24 * 60 * 60 * 1000;

  for (let i = 0; i < 12; i++) {
    const copy = allCopies[i];
    const user = students[i];
    const isLate = i < 3;
    const loanedAt = new Date(now.getTime() - (isLate ? 20 : 5) * day);
    const dueAt = new Date(loanedAt.getTime() + 14 * day);
    await db.insert(schema.loans).values({
      copyId: copy.id,
      userId: user.id,
      loanedAt,
      dueAt,
      loanedBy: librarian.id,
    });
    await db
      .update(schema.bookCopies)
      .set({ status: "loaned" })
      .where(eq(schema.bookCopies.id, copy.id));
  }

  // Nekoliko istorijskih (vraÄ‡enih) pozajmica
  for (let i = 12; i < 20; i++) {
    const copy = allCopies[i];
    const user = students[i % students.length];
    const loanedAt = new Date(now.getTime() - 60 * day);
    await db.insert(schema.loans).values({
      copyId: copy.id,
      userId: user.id,
      loanedAt,
      dueAt: new Date(loanedAt.getTime() + 14 * day),
      returnedAt: new Date(loanedAt.getTime() + 10 * day),
      returnedBy: librarian.id,
      loanedBy: librarian.id,
    });
  }

  console.log("â†’ Kreiram rezervacije...");
  await db.insert(schema.reservations).values([
    { bookId: insertedBooks[0].id, userId: students[20].id, status: "waiting" },
    { bookId: insertedBooks[1].id, userId: students[21].id, status: "waiting" },
  ]);
  }

  console.log("â†’ Unosim podrazumevane podeÅ¡avanja sistema...");
  await db.insert(settings).values([
    {
      key: "loan_rules",
      value: {
        studentDays: 14,
        studentMaxBooks: 3,
        teacherDays: 30,
        teacherMaxBooks: 10,
        maxRenewals: 1,
        renewalDays: 14,
        blockIfOverdue: true,
        reservationPickupDays: 3,
      },
    },
    { key: "allowed_email_domains", value: ["ss17sep.edu.rs", "skola.ss17sep.edu.rs"] },
    {
      key: "library_hours",
      value: { ponedeljak: "08:00-15:00", utorak: "08:00-15:00", sreda: "08:00-15:00", cetvrtak: "08:00-15:00", petak: "08:00-14:00", subota: "Zatvoreno", nedelja: "Zatvoreno" },
    },
    { key: "system_locked", value: false },
  ]);

  console.log(`
âœ“ Seed zavrÅ¡en.

  Test nalozi (obavezna promena: ${SEED_MUST_CHANGE ? "da" : "ne (CI)"}):
    admin@biblioteka.ss17sep.edu.rs (SEED_PASSWORD)
    admin2@biblioteka.ss17sep.edu.rs (zasebna lozinka: ${SEED_ADMIN2_PASSWORD})
    bibliotekar@biblioteka.ss17sep.edu.rs
    nastavnik1@biblioteka.ss17sep.edu.rs
    ucenik1@skola.ss17sep.edu.rs ... ucenik30@skola.ss17sep.edu.rs
`);
  await client.end();
}

main().catch(async (err) => {
  console.error("âœ— GreÅ¡ka pri seed-u:", err);
  await client.end();
  process.exit(1);
});

