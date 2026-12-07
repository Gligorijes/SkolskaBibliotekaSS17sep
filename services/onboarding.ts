/**
 * Upravljanje novim nalogama: pozivnice i uvoz iz CSV-a.
 *
 * Pravila:
 * - članski broj je stabilan identitet korisnika (nikad se ne menja kroz uvoz),
 * - postoji stroga provera školskog domena mejlova,
 * - bibliotekar kreira učenike i nastavnike; admin kreira i osoblje,
 * - postojeći admin i bibliotekar se NIKAD ne diraju (ni email, ni uloga, ni lozinka),
 * - commit upisuje snapshot za undo u roku od 24h.
 */
import { randomBytes } from "node:crypto";
import { parse } from "csv-parse/sync";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  users, passwordResetTokens, operationSnapshots, auditLogs,
  educationalProfiles, schoolYears,
  type Role,
} from "@/db/schema";
import { isAllowedSchoolEmail } from "./settings";
import { randomToken, tokenHash } from "@/lib/crypto";
import { canonicalMemberNumber } from "@/lib/member-code";
import { auditJson } from "@/lib/audit";

/** Tvrdo ograničenje broja redova (zaštita od memory/DB DoS). */
export const MAX_USER_IMPORT_ROWS = 10_000;

function rowLimitError(): Error & { status: number } {
  return Object.assign(
    new Error(`Fajl ima previše redova. Maksimalno ${MAX_USER_IMPORT_ROWS}.`),
    { status: 400 },
  );
}

export const USER_IMPORT_FIELDS = [
  "firstName", "lastName", "email", "memberNumber", "role",
  "grade", "department", "profile",
] as const;
export type UserField = (typeof USER_IMPORT_FIELDS)[number];
export type UserColumnMapping = Partial<Record<string, UserField>>;

export const userRowSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(320),
  memberNumber: z.string().trim().max(32).optional().nullable(),
  role: z.enum(["student", "teacher"]),
  grade: z.coerce.number().int().min(1).max(4).optional().nullable(),
  department: z.string().trim().max(40).optional().nullable(),
  profile: z.string().trim().max(120).optional().nullable(),
});

export type UserRow = z.infer<typeof userRowSchema>;

export interface UserImportError {
  row: number;
  message: string;
}

export interface UserImportPreview {
  total: number;
  valid: UserRow[];
  errors: UserImportError[];
  sanitizedCount: number;
  /** Mejlovi koji bi bili preskočeni jer pripadaju postojećim nalogima. */
  existing: string[];
}

export interface UserImportAnalysis {
  headers: Array<{ key: string; label: string }>;
  suggestedMapping: UserColumnMapping;
  sampleRows: Array<Record<string, string>>;
}

const USER_HEADER_ALIASES: UserColumnMapping = {
  ime: "firstName", firstname: "firstName", imeiprezime: "firstName",
  prezime: "lastName", lastname: "lastName",
  email: "email", mejl: "email", eposta: "email",
  clanskibroj: "memberNumber", članskibroj: "memberNumber", membernumber: "memberNumber",
  uloga: "role", role: "role",
  razred: "grade", grade: "grade",
  odeljenje: "department", department: "department",
  profil: "profile", obrazovniprofil: "profile",
};

function normalizeHeader(raw: string): string {
  // searchKey normalizuje ćirilicu u latinicu i uklanja dijakritiku.
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9čćžšđ]/gi, "");
}

function sanitizeCell(value: string): { value: string; changed: boolean } {
  if (/^[\s]*[=+\-@\t\r]/.test(value)) return { value: `'${value}`, changed: true };
  return { value, changed: false };
}

async function parseRows(
  buffer: Buffer,
  fileName: string,
): Promise<{ headers: Array<{ key: string; label: string }>; rows: Array<Record<string, string>> }> {
  const isExcel = /\.(xlsx|xlsm)$/i.test(fileName);
  if (isExcel) {
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
    const sheet = wb.worksheets[0];
    if (!sheet) return { headers: [], rows: [] };
    if (sheet.rowCount > MAX_USER_IMPORT_ROWS + 1) throw rowLimitError();
    const headers: Array<{ key: string; label: string }> = [];
    const rows: Array<Record<string, string>> = [];
    const seen = new Set<string>();
    sheet.eachRow((row, rowNumber) => {
      const cells = row.values as Array<unknown>;
      if (rowNumber === 1) {
        for (const h of cells.slice(1)) {
          const label = String(h ?? "");
          const key = normalizeHeader(label);
          if (key && !seen.has(key)) {
            seen.add(key);
            headers.push({ key, label });
          }
        }
        return;
      }
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        const v = cells[i + 1];
        obj[h.key] = v == null ? "" : String(v);
      });
      rows.push(obj);
    });
    return { headers, rows };
  }

  const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
  let originals: string[] = [];
  const records = parse(text, {
    columns: (headers: string[]) => {
      originals = headers.map((h) => String(h ?? ""));
      return originals.map((h) => normalizeHeader(h));
    },
    skip_empty_lines: true,
    trim: true,
    bom: true,
    relax_column_count: true,
    to_line: MAX_USER_IMPORT_ROWS + 2,
  }) as Array<Record<string, unknown>>;
  if (records.length > MAX_USER_IMPORT_ROWS) throw rowLimitError();
  const seen = new Set<string>();
  const headers = originals
    .map((label) => ({ key: normalizeHeader(label), label }))
    .filter((h) => h.key && !seen.has(h.key) && Boolean(seen.add(h.key)));
  const rows = records.map((r) =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? "" : String(v)])),
  );
  return { headers, rows };
}

export async function analyzeUserImport(
  buffer: Buffer,
  fileName: string,
): Promise<UserImportAnalysis> {
  const { headers, rows } = await parseRows(buffer, fileName);
  const suggestedMapping: UserColumnMapping = {};
  for (const h of headers) {
    const target = USER_HEADER_ALIASES[h.key];
    if (target) suggestedMapping[h.key] = target;
  }
  return { headers, suggestedMapping, sampleRows: rows.slice(0, 5) };
}

function effectiveMapping(headers: Array<{ key: string }>, mapping?: UserColumnMapping): UserColumnMapping {
  if (mapping) return mapping;
  const auto: UserColumnMapping = {};
  for (const h of headers) if (USER_HEADER_ALIASES[h.key]) auto[h.key] = USER_HEADER_ALIASES[h.key];
  return auto;
}

export async function previewUserImport(
  buffer: Buffer,
  fileName: string,
  mapping?: UserColumnMapping,
): Promise<UserImportPreview> {
  const { headers, rows } = await parseRows(buffer, fileName);
  const effective = effectiveMapping(headers, mapping);
  const valid: UserRow[] = [];
  const errors: UserImportError[] = [];
  const existing: string[] = [];
  let sanitizedCount = 0;
  const seenEmails = new Set<string>();

  for (const [index, raw] of rows.entries()) {
    const mapped: Record<string, string> = {};
    for (const [sourceKey, target] of Object.entries(effective)) {
      if (!target) continue;
      const safe = sanitizeCell(String(raw[sourceKey] ?? ""));
      if (safe.changed) sanitizedCount++;
      mapped[target] = safe.value;
    }
    const parsed = userRowSchema.safeParse(mapped);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      errors.push({
        row: index + 2,
        message: first ? `${first.path.join(".") || "red"}: ${first.message}` : "Neispravan red.",
      });
      continue;
    }
    if (!(await isAllowedSchoolEmail(parsed.data.email))) {
      errors.push({ row: index + 2, message: `email: Domen nije dozvoljen za školske naloge.` });
      continue;
    }
    if (seenEmails.has(parsed.data.email) || existing.includes(parsed.data.email)) {
      errors.push({ row: index + 2, message: "email: Duplikat u fajlu." });
      continue;
    }
    seenEmails.add(parsed.data.email);
    valid.push(parsed.data);
  }

  if (valid.length) {
    const emails = valid.map((r) => r.email);
    const found = await db
      .select({ email: users.email })
      .from(users)
      .where(inArray(users.email, emails));
    for (const row of found) existing.push(row.email);
  }
  return { total: rows.length, valid, errors, sanitizedCount, existing };
}

function generateMemberNumber(): string {
  return `CL-${randomBytes(5).toString("hex").toUpperCase()}`;
}

export class OnboardingError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Creation options for a single invite (UI forma). */
export interface InviteInput {
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  grade?: number | null;
  department?: string | null;
  profileId?: string | null;
  memberNumber?: string | null;
}

export interface CreateUserInput extends InviteInput {
  /** Privremena lozinka (bibliotekar je postavlja). Ako izostane, nalog nema login. */
  password?: string | null;
}

function localPlaceholderEmail(first: string, last: string): string {
  const slug = (first + "." + last)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.|\.$/g, "")
    .slice(0, 40) || "korisnik";
  return `${slug}.${randomBytes(3).toString("hex")}@nema-email.lokal`;
}

async function assertCanCreateRole(role: Role, actorRole: Role) {
  if (role === "admin" && actorRole !== "admin") {
    throw new OnboardingError("Samo administrator može da kreira administratore.", 403);
  }
  if (role === "librarian" && actorRole !== "admin") {
    throw new OnboardingError("Samo administrator može da kreira bibliotekare.", 403);
  }
  if (!["student", "teacher", "librarian", "admin"].includes(role)) {
    throw new OnboardingError("Nevažeća uloga.", 400);
  }
}

/**
 * Kreira nalog direktno (lokalni/bibliotekar-first režim).
 * - email opciono (ako nema, postavlja se interni placeholder)
 * - lozinka opciona: ako je postavljena, korisnik mora da je promeni na prvi login
 * - ako lozinka nije postavljena, nalog nema login (korisnik se vodi ručno preko bibliotekara)
 */
export async function createUserDirect(input: CreateUserInput, actorRole: Role, actorId: string) {
  await assertCanCreateRole(input.role, actorRole);
  const rawEmail = input.email?.trim().toLowerCase() ?? "";
  const email = rawEmail || localPlaceholderEmail(input.firstName, input.lastName);
  if (rawEmail) {
    if (!(await isAllowedSchoolEmail(rawEmail))) {
      throw new OnboardingError("Domen email adrese nije dozvoljen.", 400);
    }
  }

  let passwordHash: string | null = null;
  if (input.password && input.password.trim()) {
    const { hashPassword, passwordSchema } = await import("@/lib/password");
    const pw = passwordSchema.safeParse(input.password);
    if (!pw.success) {
      throw new OnboardingError(pw.error.issues[0]?.message ?? "Lozinka nije ispravna.", 400);
    }
    passwordHash = await hashPassword(input.password);
  }

  return db.transaction(async (tx) => {
    const [already] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (already) throw new OnboardingError("Nalog sa ovom email adresom već postoji.", 409);

    const [activeYear] = await tx
      .select({ id: schoolYears.id })
      .from(schoolYears)
      .where(eq(schoolYears.isActive, true))
      .limit(1);

    const provided = input.memberNumber?.trim();
    const memberNumber = canonicalMemberNumber(provided) || provided || generateMemberNumber();
    if (memberNumber) {
      const [dup] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.memberNumber, memberNumber))
        .limit(1);
      if (dup) throw new OnboardingError("Članski broj je već zauzet.", 409);
    }

    const [created] = await tx
      .insert(users)
      .values({
        email,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        role: input.role,
        grade: input.role === "student" ? input.grade ?? null : null,
        department: input.department ?? null,
        profileId: input.profileId ?? null,
        memberNumber,
        schoolYearId: activeYear?.id ?? null,
        mustChangePassword: Boolean(passwordHash),
        isActive: true,
        passwordHash,
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorId: actorId,
      action: "user.created",
      entityType: "user",
      entityId: created.id,
      newValue: auditJson({ email, role: input.role, memberNumber, hasPassword: Boolean(passwordHash) }),
    });

    return { user: created, generatedEmail: rawEmail ? null : email };
  });
}

/** Ručno postavljanje/ reset lozinke (admin/bibliotekar). */
export async function adminSetPassword(
  targetUserId: string,
  password: string,
  actorId: string,
  actorRole: Role,
) {
  const { hashPassword, passwordSchema } = await import("@/lib/password");
  const pw = passwordSchema.safeParse(password);
  if (!pw.success) throw new OnboardingError(pw.error.issues[0]?.message ?? "Lozinka nije ispravna.", 400);

  return db.transaction(async (tx) => {
    const [target] = await tx.select().from(users).where(eq(users.id, targetUserId)).limit(1);
    if (!target) throw new OnboardingError("Korisnik nije pronađen.", 404);
    if ((target.role === "admin" || target.role === "librarian") && actorRole !== "admin" && actorId !== target.id) {
      throw new OnboardingError("Samo administrator može da menja lozinku osoblja.", 403);
    }
    const passwordHash = await hashPassword(password);
    await tx.update(users).set({ passwordHash, mustChangePassword: true, updatedAt: new Date() }).where(eq(users.id, targetUserId));
    // Poništi sve aktivne sesije i reset tokene.
    const { sessions } = await import("@/db/schema");
    await tx.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, targetUserId), isNull(sessions.revokedAt)));
    await tx.update(passwordResetTokens).set({ usedAt: new Date() }).where(and(eq(passwordResetTokens.userId, targetUserId), isNull(passwordResetTokens.usedAt)));
    await tx.insert(auditLogs).values({
      actorId,
      action: "user.password_reset_by_staff",
      entityType: "user",
      entityId: targetUserId,
      newValue: auditJson({ mustChangePassword: true }),
    });
    return { ok: true as const };
  });
}


export interface CommitUserImportResult {
  ok: true;
  created: number;
  skipped: number;
  errors: UserImportError[];
  snapshotId: string | null;
  invites: Array<{ email: string; token: string }>;
}

export async function commitUserImport(
  preview: UserImportPreview,
  actorRole: Role,
  actorId: string,
  fileName: string,
): Promise<CommitUserImportResult> {
  const skipEmails = new Set(preview.existing.map((e) => e.toLowerCase()));
  // Bibliotekar ne može da kreira osoblje, čak ni ako je CSV izmenjen.
  const allowedRoles: Role[] = actorRole === "admin"
    ? ["student", "teacher", "librarian", "admin"]
    : ["student", "teacher"];
  const createdIds: string[] = [];
  const invites: Array<{ email: string; token: string; tokenId: string }> = [];

  await db.transaction(async (tx) => {
    for (const row of preview.valid) {
      if (skipEmails.has(row.email) || !allowedRoles.includes(row.role)) continue;
      // Konačna provera u transakciji (zaštita od trke sa drugim uvozom).
      const [already] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, row.email))
        .limit(1);
      if (already) continue;

      let profileId: string | null = null;
      if (row.profile) {
        const [profile] = await tx
          .select({ id: educationalProfiles.id })
          .from(educationalProfiles)
          .where(eq(educationalProfiles.name, row.profile))
          .limit(1);
        profileId = profile?.id ?? null;
      }
      const [activeYear] = await tx
        .select({ id: schoolYears.id })
        .from(schoolYears)
        .where(eq(schoolYears.isActive, true))
        .limit(1);
      let memberNumber = canonicalMemberNumber(row.memberNumber) || generateMemberNumber();
      const [taken] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.memberNumber, memberNumber))
        .limit(1);
      if (taken) {
        if (row.memberNumber) continue;
        memberNumber = generateMemberNumber();
      }

      const now = new Date();
      const [user] = await tx
        .insert(users)
        .values({
          email: row.email,
          firstName: row.firstName,
          lastName: row.lastName,
          role: row.role,
          grade: row.grade ?? null,
          department: row.department ?? null,
          profileId,
          schoolYearId: activeYear?.id ?? null,
          memberNumber,
          passwordHash: null,
          mustChangePassword: true,
          isActive: true,
          accountStatus: "active",
        })
        .returning();
      createdIds.push(user.id);

      const token = randomToken();
      const [invite] = await tx
        .insert(passwordResetTokens)
        .values({
          userId: user.id,
          tokenHash: tokenHash(token),
          expiresAt: new Date(now.getTime() + 7 * 86_400_000),
        })
        .returning({ id: passwordResetTokens.id });
      invites.push({ email: row.email, token, tokenId: invite.id });
    }

    if (!createdIds.length) return;

    const [snap] = await tx
      .insert(operationSnapshots)
      .values({
        operation: "users_import",
        payload: {
          fileName,
          userIds: createdIds,
          tokenIds: invites.map((i) => i.tokenId),
        } as never,
        createdBy: actorId,
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .returning({ id: operationSnapshots.id });
    if (!snap) throw new OnboardingError("Snapshot nije kreiran.", 500);
    await tx.insert(auditLogs).values({
      actorId,
      action: "users.imported",
      entityType: "users",
      entityId: snap.id,
      newValue: auditJson({ created: createdIds.length, fileName }),
    });
  });

  return {
    ok: true,
    created: createdIds.length,
    skipped: preview.valid.length - createdIds.length,
    errors: preview.errors,
    snapshotId: null, // klijent dobija poslednji users_import snapshot iz GET-a
    invites: invites.map(({ email, token }) => ({ email, token })),
  };
}

/** Vraća ID poslednjeg neponištenog users_import snapshot-a. */
export async function latestUserImportSnapshotId(): Promise<string | null> {
  const [snap] = await db
    .select({ id: operationSnapshots.id })
    .from(operationSnapshots)
    .where(
      and(
        eq(operationSnapshots.operation, "users_import"),
        isNull(operationSnapshots.undoneAt),
      ),
    )
    .orderBy(desc(operationSnapshots.createdAt))
    .limit(1);
  return snap?.id ?? null;
}

/** Poništava uvoz korisnika: briše samo novo kreirane naloge bez pozajmica. */
export async function undoUserImport(snapshotId: string, actorId: string, actorRole: Role) {
  return db.transaction(async (tx) => {
    const [snap] = await tx
      .select()
      .from(operationSnapshots)
      .where(eq(operationSnapshots.id, snapshotId))
      .limit(1);
    if (!snap) throw new OnboardingError("Snapshot nije pronađen.", 404);
    if (snap.operation !== "users_import") {
      throw new OnboardingError("Snapshot nije iz uvoza korisnika.", 400);
    }
    // Samo tvorac uvoza ili administrator sme da poništi tuđi uvoz.
    if (snap.createdBy !== actorId && actorRole !== "admin") {
      throw new OnboardingError("Nemaš ovlašćenje da poništiš tuđi uvoz.", 403);
    }
    if (snap.undoneAt) throw new OnboardingError("Uvoz je već poništen.", 409);
    if (snap.expiresAt < new Date()) throw new OnboardingError("Rok od 24h je istekao.", 400);

    const payload = snap.payload as { userIds: string[]; tokenIds: string[] };
    // Nikad ne briši nalog koji je u međuvremenu dobio pozajmicu.
    let removed = 0;
    for (const id of payload.userIds) {
      const counts = await tx.execute<{ n: number }>(
        sql`select count(*)::int as n from loans where user_id = ${id}`,
      );
      if ((counts[0]?.n ?? 0) > 0) continue;
      await tx.delete(users).where(eq(users.id, id));
      removed++;
    }
    await tx
      .update(operationSnapshots)
      .set({ undoneAt: new Date() })
      .where(eq(operationSnapshots.id, snap.id));
    await tx.insert(auditLogs).values({
      actorId,
      action: "users.import_undo",
      entityType: "users",
      entityId: snap.id,
      oldValue: { removed, requested: payload.userIds.length } as never,
    });
    return { ok: true, removed };
  });
}
