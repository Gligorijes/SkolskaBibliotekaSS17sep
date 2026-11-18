/** Čitanje i upis podešavanja sistema iz/u tabelu `settings`. */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings, auditLogs } from "@/db/schema";
import { DEFAULT_LOAN_RULES, parseLoanRules, type LoanRules } from "./loan-rules";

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
      newValue: { value } as never,
    });
  }
}

export async function getLoanRules(): Promise<LoanRules> {
  return parseLoanRules(await getSetting("loan_rules", DEFAULT_LOAN_RULES));
}

export async function getAllowedGoogleDomains(): Promise<string[]> {
  return getSetting<string[]>("allowed_google_domains", ["ss17sep.edu.rs"]);
}
