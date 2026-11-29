/** Čitanje i upis podešavanja sistema iz/u tabelu `settings`. */
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { settings, auditLogs } from "@/db/schema";
import { auditJson } from "@/lib/audit";
import { DEFAULT_LOAN_RULES, parseLoanRules, type LoanRules } from "./loan-rules";

/** Kanonski domen i podrazumevani domeni – ostali se podešavaju u administraciji. */
export const DEFAULT_EMAIL_DOMAIN = "ss17sep.edu.rs";
export const DEFAULT_EMAIL_DOMAINS = [DEFAULT_EMAIL_DOMAIN, "skola.ss17sep.edu.rs"];

/** Godina dana nakon arhiviranja – razumno za podatke maloletnih učenika. */
export const DEFAULT_RETENTION_DAYS = 365;

export const retentionDaysSchema = z.number().int().min(365).max(3650);

const domainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Neispravan domen.")
  .refine((d) => !d.startsWith("-") && !d.endsWith("-"), "Neispravan domen.");

const domainsSchema = z.array(domainSchema).min(1);

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return (row?.value as T) ?? fallback;
}

export async function setSetting(key: string, value: unknown, actorId?: string) {
  await db
    .insert(settings)
    .values({ key, value, updatedBy: actorId })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedAt: new Date(), updatedBy: actorId },
    });
  if (actorId) {
    await db.insert(auditLogs).values({
      actorId,
      action: "settings.updated",
      entityType: "settings",
      entityId: key,
      newValue: auditJson({ value }),
    });
  }
}

export async function getLoanRules(): Promise<LoanRules> {
  return parseLoanRules(await getSetting("loan_rules", DEFAULT_LOAN_RULES));
}

/** Domeni dozvoljeni za Google prijavu – uvek validirani, nikad slepo povereni. */
export async function getAllowedGoogleDomains(): Promise<string[]> {
  const parsed = domainsSchema.safeParse(
    await getSetting("allowed_google_domains", DEFAULT_EMAIL_DOMAINS),
  );
  return parsed.success ? parsed.data : DEFAULT_EMAIL_DOMAINS;
}

/** Domeni školskih mejlova za nove naloge i uvoz (stari nalozi se ne diraju). */
export async function getAllowedEmailDomains(): Promise<string[]> {
  const parsed = domainsSchema.safeParse(
    await getSetting("allowed_email_domains", DEFAULT_EMAIL_DOMAINS),
  );
  return parsed.success ? parsed.data : DEFAULT_EMAIL_DOMAINS;
}

/** Stroga provera celog domena – `evil-ss17sep.edu.rs` ne prolazi. */
export async function isAllowedSchoolEmail(email: string): Promise<boolean> {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  const domains = await getAllowedEmailDomains();
  return domains.includes(domain);
}

/** Rok čuvanja ličnih podataka posle arhiviranja (u danima). */
export async function getRetentionDays(): Promise<number> {
  const parsed = retentionDaysSchema.safeParse(
    await getSetting("retention_days", DEFAULT_RETENTION_DAYS),
  );
  return parsed.success ? parsed.data : DEFAULT_RETENTION_DAYS;
}

export { domainSchema, domainsSchema };
