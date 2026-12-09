/**
 * Kompletna Ã…Â¡ema baze podataka (Drizzle ORM + PostgreSQL).
 *
 * KLASIFIKACIJA PODATAKA (vidi docs/klasifikacija-podataka.md):
 * - JAVNO: podaci o knjigama, kontakt Ã…Â¡kole.
 * - INTERNO: Ã„Âlanski broj, razred, profil, statistika.
 * - POVERLJIVO: ime/prezime, email, istorija pozajmica, TOTP tajne, heÃ…Â¡evi tokena.
 *
 * Napomena: JMBG, adresa, telefon uÃ„Âenika i podaci o roditeljima se namerno NE Ã„Âuvaju.
 */
import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  index,
  bigint,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

/* -------------------------------------------------------------------------- */
/* Enumeracije                                                                 */
/* -------------------------------------------------------------------------- */

export const roleEnum = pgEnum("role", [
  "student",
  "teacher",
  "librarian",
  "admin",
]);

export const copyStatusEnum = pgEnum("copy_status", [
  "available", // dostupan
  "loaned", // pozajmljen
  "reserved", // rezervisan
  "repair", // u popravci
  "lost", // izgubljen
  "discarded", // otpisan
]);

export const reservationStatusEnum = pgEnum("reservation_status", [
  "waiting", // u redu Ã„Âekanja
  "ready", // spreman za preuzimanje
  "fulfilled", // preuzet
  "expired", // istekao
  "cancelled", // otkazan
]);

export const suggestionStatusEnum = pgEnum("suggestion_status", [
  "pending",
  "approved",
  "rejected",
  "purchased",
]);

export const dataRequestTypeEnum = pgEnum("data_request_type", [
  "access", // pristup / kopija podataka
  "correction", // ispravka
  "deletion", // brisanje
  "restriction", // ograniÃ„Âenje obrade
  "objection", // prigovor
]);

export const dataRequestStatusEnum = pgEnum("data_request_status", [
  "received",
  "in_progress",
  "resolved",
  "rejected",
]);

/** Zahtev za izmenu liÃ„Ânih podataka Ã¢â‚¬â€œ izmena stupa na snagu tek po odobrenju. */
export const profileRequestStatusEnum = pgEnum("profile_request_status", [
  "pending",
  "approved",
  "rejected",
]);

/**
 * Eksplicitan status naloga. `active` je i dalje podrazumevani; `graduate`
 * moÃ…Â¾e da vrati knjige ali ne pozajmljuje nove, `archived` je posle roka,
 * `anonymized` je nepovratan, a `withdrawn` za ispisane/prekid.
 */
export const accountStatusEnum = pgEnum("account_status", [
  "active",
  "graduate",
  "archived",
  "anonymized",
  "withdrawn",
]);

/* -------------------------------------------------------------------------- */
/* Obrazovni profili i Ã…Â¡kolske godine                                         */
/* -------------------------------------------------------------------------- */

export const educationalProfiles = pgTable("educational_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(), // npr. "ElektrotehniÃ„Âar raÃ„Âunara"
  field: varchar("field", { length: 160 }).notNull(), // npr. "Elektrotehnika"
  durationYears: integer("duration_years").notNull().default(4),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const schoolYears = pgTable(
  "school_years",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    label: varchar("label", { length: 16 }).notNull(), // "2026/2027"
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    isActive: boolean("is_active").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    labelIdx: uniqueIndex("school_years_label_idx").on(t.label),
    activeIdx: uniqueIndex("school_years_active_idx")
      .on(t.isActive)
      .where(sql`${t.isActive} = true`),
  }),
);

/* -------------------------------------------------------------------------- */
/* Korisnici                                                                   */
/* -------------------------------------------------------------------------- */

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 320 }).notNull(),
    passwordHash: text("password_hash"), // null kada nalog nema lokalnu lozinku (login nije potreban)
    firstName: varchar("first_name", { length: 100 }).notNull(),
    lastName: varchar("last_name", { length: 100 }).notNull(),
    role: roleEnum("role").notNull().default("student"),

    // Ã…Â kolski podaci (minimum potrebnih)
    grade: integer("grade"), // 1..4
    department: varchar("department", { length: 40 }), // npr. "I-1"
    profileId: uuid("profile_id").references(() => educationalProfiles.id),
    schoolYearId: uuid("school_year_id").references(() => schoolYears.id),

    // Kanonski oblik: velika slova, bez `SB17SEP:` prefiksa. Funkcionalni
    // unique indeks nad upper(member_number) se kreira migracijom 0004
    // (izvan Drizzle snapshot-a, kao i FTS/trigram indeksi nad knjigama).
    memberNumber: varchar("member_number", { length: 32 }).notNull(),

    // Bezbednost
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    twoFactorSecret: text("two_factor_secret"), // AES-256-GCM Ã…Â¡ifrovano (vidi lib/crypto.ts)
    lastTotpStep: bigint("last_totp_step", { mode: "number" }), // spreÄava ponovnu upotrebu koda

    // Stanje naloga
    accountStatus: accountStatusEnum("account_status").notNull().default("active"),
    isActive: boolean("is_active").notNull().default(true),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    graduatedAt: timestamp("graduated_at", { withTimezone: true }),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    transitionExcluded: boolean("transition_excluded").notNull().default(false),
    anonymizedAt: timestamp("anonymized_at", { withTimezone: true }), // neopozivo anonimizovan
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    failedLoginCount: integer("failed_login_count").notNull().default(0),

    // Saglasnost za opcione obaveÃ…Â¡taje o novim knjigama (PRISTANAK, ne pravni osnov)
    newBookEmailConsent: boolean("new_book_email_consent").notNull().default(false),
    privacyNoticeAcceptedAt: timestamp("privacy_notice_accepted_at", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    emailIdx: uniqueIndex("users_email_idx").on(t.email),
    memberIdx: uniqueIndex("users_member_number_idx").on(t.memberNumber),
    gradeIdx: index("users_grade_idx").on(t.grade, t.department),
    profileIdx: index("users_profile_idx").on(t.profileId),
  }),
);

export const twoFactorBackupCodes = pgTable(
  "two_factor_backup_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(), // argon2 heÃ…Â¡ jednokratnog koda
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ userIdx: index("backup_codes_user_idx").on(t.userId) }),
);

/* -------------------------------------------------------------------------- */
/* Sesije, tokeni, pokuÃ…Â¡aji prijave                                           */
/* -------------------------------------------------------------------------- */

/**
 * Refresh token porodice. Rotacija: stari token se poniÃ…Â¡tava, novi se izdaje.
 * Ako se iskoristi veÃ„â€¡ iskoriÃ…Â¡Ã„â€¡en token -> cela porodica se poniÃ…Â¡tava (reuse detection).
 */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    familyId: uuid("family_id").notNull(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(), // SHA-256 heÃ…Â¡ refresh tokena
    deviceLabel: varchar("device_label", { length: 200 }),
    ipHash: varchar("ip_hash", { length: 64 }), // heÃ…Â¡ovan IP (HMAC sa tajnim kljuÃ„Âem)
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }), // popunjava se pri rotaciji
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (t) => ({
    tokenIdx: uniqueIndex("sessions_token_idx").on(t.tokenHash),
    familyIdx: index("sessions_family_idx").on(t.familyId),
    userIdx: index("sessions_user_idx").on(t.userId),
  }),
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(), // Ã„Âuva se SAMO heÃ…Â¡
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(), // 1 sat
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ tokenIdx: uniqueIndex("reset_token_idx").on(t.tokenHash) }),
);

/** Evidence pokuÃ…Â¡aja prijave po IP/email za rate limiting i upozorenja. */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: varchar("key", { length: 320 }).notNull(), // "ip:<hash>" ili "user:<id>"
    success: boolean("success").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ keyIdx: index("login_attempts_key_idx").on(t.key, t.createdAt) }),
);

/* -------------------------------------------------------------------------- */
/* Katalog: knjiga i primerak (odvojeni entiteti)                             */
/* -------------------------------------------------------------------------- */

export const books = pgTable(
  "books",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 400 }).notNull(),
    subtitle: varchar("subtitle", { length: 400 }),
    // Normalizovani kljuÃ„Â za pretragu (latinica, bez dijakritika) Ã¢â‚¬â€œ Ã„â€¡irilica i latinica daju isti rezultat.
    searchText: text("search_text"),
    authors: text("authors").notNull(), // JSON niz autora
    publisher: varchar("publisher", { length: 200 }),
    publishYear: integer("publish_year"),
    isbn: varchar("isbn", { length: 32 }),
    udk: varchar("udk", { length: 64 }), // signatura / UDK
    category: varchar("category", { length: 120 }),
    language: varchar("language", { length: 40 }).default("srpski"),
    pages: integer("pages"),
    description: text("description"), // sanitizovan prikaz (vidi lib/sanitize.ts)
    coverUrl: text("cover_url"),
    tags: text("tags").notNull().default("[]"), // JSON niz
    // Otpis (istorija se Ã„Âuva, fiziÃ„Âki se ne briÃ…Â¡e)
    discardedAt: timestamp("discarded_at", { withTimezone: true }),
    discardReason: text("discard_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    isbnIdx: uniqueIndex("books_isbn_idx").on(t.isbn),
    titleIdx: index("books_title_idx").on(t.title),
    categoryIdx: index("books_category_idx").on(t.category),
  }),
);

export const bookCopies = pgTable(
  "book_copies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    inventoryNumber: varchar("inventory_number", { length: 64 }).notNull(),
    barcode: varchar("barcode", { length: 64 }).notNull(),
    status: copyStatusEnum("status").notNull().default("available"),
    acquiredAt: date("acquired_at"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    inventoryIdx: uniqueIndex("copies_inventory_idx").on(t.inventoryNumber),
    barcodeIdx: uniqueIndex("copies_barcode_idx").on(t.barcode),
    bookIdx: index("copies_book_idx").on(t.bookId),
  }),
);

/** Obavezna lektira po razredu i profilu (ili opÃ…Â¡ta ako je profileId null). */
export const requiredReadings = pgTable(
  "required_readings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    grade: integer("grade").notNull(),
    profileId: uuid("profile_id").references(() => educationalProfiles.id),
    schoolYearId: uuid("school_year_id").references(() => schoolYears.id),
    recommendedBy: uuid("recommended_by").references(() => users.id), // nastavnik/bibliotekar
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    uniq: uniqueIndex("required_readings_uniq").on(t.bookId, t.grade, t.profileId, t.schoolYearId),
  }),
);

export const bookTags = pgTable(
  "book_tags",
  {
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    tag: varchar("tag", { length: 80 }).notNull(),
  },
  (t) => ({ pk: index("book_tags_book_idx").on(t.bookId) }),
);

/* -------------------------------------------------------------------------- */
/* Pozajmice i rezervacije                                                    */
/* -------------------------------------------------------------------------- */

export const loans = pgTable(
  "loans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    copyId: uuid("copy_id")
      .notNull()
      .references(() => bookCopies.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    loanedAt: timestamp("loaned_at", { withTimezone: true }).defaultNow().notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
    renewedAt: timestamp("renewed_at", { withTimezone: true }),
    renewalCount: integer("renewal_count").notNull().default(0),
    loanedBy: uuid("loaned_by").references(() => users.id), // bibliotekar koji je izdao
    returnedBy: uuid("returned_by").references(() => users.id),
    reminder2DaysSent: boolean("reminder_2_days_sent").notNull().default(false),
    reminderDueSent: boolean("reminder_due_sent").notNull().default(false),
    reminderOverdueSent: boolean("reminder_overdue_sent").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    copyIdx: index("loans_copy_idx").on(t.copyId),
    userIdx: index("loans_user_idx").on(t.userId, t.returnedAt),
    dueIdx: index("loans_due_idx").on(t.dueAt, t.returnedAt),
    activeCopyIdx: uniqueIndex("loans_active_copy_uniq")
      .on(t.copyId)
      .where(sql`${t.returnedAt} is null`),
  }),
);

export const reservations = pgTable(
  "reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    copyId: uuid("copy_id").references(() => bookCopies.id), // konkretan primerak rezervisan za preuzimanje
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: reservationStatusEnum("status").notNull().default("waiting"),
    reservedAt: timestamp("reserved_at", { withTimezone: true }).defaultNow().notNull(),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }), // 3 dana nakon readyAt
    fulfilledAt: timestamp("fulfilled_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** Terminalni datum (fulfilled/cancelled/expired) Ã¢â‚¬â€œ retencija se raÃ„Âuna od njega. */
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    bookIdx: index("reservations_book_idx").on(t.bookId, t.status),
    userIdx: index("reservations_user_idx").on(t.userId, t.status),
    closedAtIdx: index("reservations_closed_at_idx").on(t.closedAt),
    activeBookIdx: uniqueIndex("reservations_active_user_book_uniq")
      .on(t.userId, t.bookId)
      .where(sql`${t.status} in ('waiting', 'ready')`),
    heldCopyIdx: uniqueIndex("reservations_held_copy_uniq")
      .on(t.copyId)
      .where(sql`${t.status} = 'ready'`),
  }),
);

export const purchaseSuggestions = pgTable(
  "purchase_suggestions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    title: varchar("title", { length: 400 }).notNull(),
    author: varchar("author", { length: 300 }),
    isbn: varchar("isbn", { length: 32 }),
    note: text("note"),
    status: suggestionStatusEnum("status").notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ userIdx: index("suggestions_user_idx").on(t.userId) }),
);

/* -------------------------------------------------------------------------- */
/* Audit, zahtevi za podatke, incidenti, podeÃ…Â¡avanja                          */
/* -------------------------------------------------------------------------- */

/** Neizmenjiv audit log (append-only; aplikacija nema UPDATE/DELETE prava). */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id").references(() => users.id),
    action: varchar("action", { length: 120 }).notNull(),
    entityType: varchar("entity_type", { length: 80 }).notNull(),
    entityId: varchar("entity_id", { length: 80 }),
    oldValue: jsonb("old_value"),
    newValue: jsonb("new_value"),
    ipHash: varchar("ip_hash", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    actorIdx: index("audit_actor_idx").on(t.actorId, t.createdAt),
    createdIdx: index("audit_created_idx").on(t.createdAt),
  }),
);

export const dataRequests = pgTable(
  "data_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    type: dataRequestTypeEnum("type").notNull(),
    detail: text("detail"),
    status: dataRequestStatusEnum("status").notNull().default("received"),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(), // 30 dana
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    handledBy: uuid("handled_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ userIdx: index("data_requests_user_idx").on(t.userId) }),
);

/**
 * Evidencija zahteva za izmenu podataka na profilu (ime, prezime, razred,
 * odeljenje). Podaci se menjaju iskljuÃ„Âivo u `decideProfileChangeRequest`,
 * nakon Ã…Â¡to bibliotekar ili administrator odobri zahtev.
 */
export const profileChangeRequests = pgTable(
  "profile_change_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    status: profileRequestStatusEnum("status").notNull().default("pending"),
    /** Samo polja koja se zaista menjaju: { firstName?, lastName?, grade?, department? }. */
    changes: jsonb("changes").notNull(),
    note: text("note"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: uuid("decided_by").references(() => users.id),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userIdx: index("profile_requests_user_idx").on(t.userId, t.status),
    statusIdx: index("profile_requests_status_idx").on(t.status),
  }),
);

export const incidents = pgTable("incidents", {
  id: uuid("id").defaultRandom().primaryKey(),
  reportedAt: timestamp("reported_at", { withTimezone: true }).defaultNow().notNull(),
  description: text("description").notNull(),
  dataCategories: text("data_categories").notNull(), // CSV/JSON
  affectedCount: integer("affected_count").notNull().default(0),
  measures: text("measures"),
  status: varchar("status", { length: 40 }).notNull().default("open"),
  notifiedCommissionerAt: timestamp("notified_commissioner_at", { withTimezone: true }),
  notifiedSubjectsAt: timestamp("notified_subjects_at", { withTimezone: true }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => users.id),
});

/** PodeÃ…Â¡avanja sistema kao JSON kljuÃ„Â->vrednost. */
export const settings = pgTable("settings", {
  key: varchar("key", { length: 120 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
});

/** Ã…Â abloni mejlova (ureÃ„â€˜ljivi u admin panelu). */
export const emailTemplates = pgTable("email_templates", {
  key: varchar("key", { length: 120 }).primaryKey(),
  subject: varchar("subject", { length: 300 }).notNull(),
  bodyHtml: text("body_html").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Red mejlova za pouzdano slanje (jobovi ga preraÃ„â€˜uju). */
export const emailQueue = pgTable(
  "email_queue",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    toEmail: varchar("to_email", { length: 320 }).notNull(),
    templateKey: varchar("template_key", { length: 120 }),
    subject: varchar("subject", { length: 300 }).notNull(),
    bodyHtml: text("body_html").notNull(),
    attempts: integer("attempts").notNull().default(0),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    /** Privremena oznaka da red obraÃ„â€˜uje neki cron worker (stale se oslobaÃ„â€˜a). */
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ pendingIdx: index("email_queue_pending_idx").on(t.sentAt, t.createdAt) }),
);

/** Snapshot za undo masovnih operacija (prelazak godine, uvoz, brisanje), 24h. */
export const operationSnapshots = pgTable(
  "operation_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    operation: varchar("operation", { length: 120 }).notNull(),
    payload: jsonb("payload").notNull(),
    createdBy: uuid("created_by").references(() => users.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ expiresIdx: index("operation_snapshots_expires_idx").on(t.expiresAt) }),
);

/** Evidencija batch-a uvoza knjiga (istorija + undo kroz operation_snapshots). */
export const importBatches = pgTable(
  "import_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    onConflict: varchar("on_conflict", { length: 16 }).notNull().default("skip"), // "skip" | "update"
    totalRows: integer("total_rows").notNull().default(0),
    insertedCount: integer("inserted_count").notNull().default(0),
    updatedCount: integer("updated_count").notNull().default(0),
    skippedCount: integer("skipped_count").notNull().default(0),
    errorCount: integer("error_count").notNull().default(0),
    mapping: jsonb("mapping").$type<Record<string, string> | null>(),
    snapshotId: uuid("snapshot_id").references(() => operationSnapshots.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => users.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    createdIdx: index("import_batches_created_idx").on(t.createdAt),
    createdByIdx: index("import_batches_created_by_idx").on(t.createdBy),
    expiresIdx: index("import_batches_expires_idx").on(t.expiresAt),
  }),
);

export type ImportBatch = typeof importBatches.$inferSelect;

/** Zapis o pregledu tuÃ„â€˜eg profila od strane osoblja (ZZPL zaÃ…Â¡tita od zloupotrebe). */
export const profileAccessLogs = pgTable(
  "profile_access_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => users.id),
    reason: varchar("reason", { length: 200 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ idx: index("profile_access_idx").on(t.actorId, t.createdAt) }),
);

/* -------------------------------------------------------------------------- */
/* Relacije (korisno za Drizzle upite)                                        */
/* -------------------------------------------------------------------------- */

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(educationalProfiles, {
    fields: [users.profileId],
    references: [educationalProfiles.id],
  }),
  schoolYear: one(schoolYears, {
    fields: [users.schoolYearId],
    references: [schoolYears.id],
  }),
  loans: many(loans),
  reservations: many(reservations),
  suggestions: many(purchaseSuggestions),
  sessions: many(sessions),
}));

export const booksRelations = relations(books, ({ many }) => ({
  copies: many(bookCopies),
  requiredReadings: many(requiredReadings),
  reservations: many(reservations),
}));

export const bookCopiesRelations = relations(bookCopies, ({ one, many }) => ({
  book: one(books, { fields: [bookCopies.bookId], references: [books.id] }),
  loans: many(loans),
}));

export const loansRelations = relations(loans, ({ one }) => ({
  copy: one(bookCopies, { fields: [loans.copyId], references: [bookCopies.id] }),
  user: one(users, { fields: [loans.userId], references: [users.id] }),
}));

export const reservationsRelations = relations(reservations, ({ one }) => ({
  book: one(books, { fields: [reservations.bookId], references: [books.id] }),
  user: one(users, { fields: [reservations.userId], references: [users.id] }),
}));

/* -------------------------------------------------------------------------- */
/* Tipovi izvedeni iz Ã…Â¡eme                                                    */
/* -------------------------------------------------------------------------- */

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Role = User["role"];
export type Book = typeof books.$inferSelect;
export type BookCopy = typeof bookCopies.$inferSelect;
export type Loan = typeof loans.$inferSelect;
export type Reservation = typeof reservations.$inferSelect;
export type ProfileChangeRequest = typeof profileChangeRequests.$inferSelect;
export type CopyStatus = BookCopy["status"];




