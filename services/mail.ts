/**
 * Slanje mejlova preko SMTP (Nodemailer).
 * - svi mejlovi se prvo upisuju u email_queue (pouzdanost, retry)
 * - u development okruženju, ako SMTP nije podešen, mejl se samo loguje
 * - sadržaj šablona dolazi iz baze (admin može da ih uredi)
 */
import nodemailer, { type Transporter } from "nodemailer";
import { and, eq, gte, inArray, isNull, or, asc, lt } from "drizzle-orm";
import { db } from "@/db";
import { emailQueue, emailTemplates } from "@/db/schema";
import { getEnv } from "@/lib/env";

let transporter: Transporter | null = null;

function getTransporter() {
  const env = getEnv();
  if (!env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

/** Dodaje mejl u red (ne blokira korisnički zahtev). */
export async function queueEmail(
  to: string,
  subject: string,
  bodyHtml: string,
  templateKey?: string,
) {
  await db.insert(emailQueue).values({ toEmail: to, subject, bodyHtml, templateKey });
}

/** Iz kostagrama šablona iz baze (ili podrazumevanog teksta). */
async function render(templateKey: string, fallbackSubject: string, fallbackBody: string, vars: Record<string, string>) {
  const [row] = await db
    .select()
    .from(emailTemplates)
    .where(eq(emailTemplates.key, templateKey))
    .limit(1);
  let subject = row?.subject ?? fallbackSubject;
  let body = row?.bodyHtml ?? fallbackBody;
  for (const [key, value] of Object.entries(vars)) {
    const safe = escapeHtml(value);
    subject = subject.replaceAll(`{{${key}}}`, safe);
    body = body.replaceAll(`{{${key}}}`, safe);
  }
  return { subject, body };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/** Koliko dugo se zaglavljeni (stale) claim sme zadržati pre ponovnog slanja. */
const CLAIM_STALE_MS = 10 * 60_000;

/**
 * Prozira red mejlova (poziva se iz cron job-a).
 * Redovi se preuzimaju atomarnim `UPDATE ... WHERE locked_at IS NULL` u
 * transakciji sa `SKIP LOCKED`, tako da dva istovremena workera ne šalju
 * istu poruku dvaput. Ako worker pukne, claim ističe posle 10 minuta.
 */
export async function processEmailQueue(batchSize = 20) {
  const env = getEnv();
  const transport = getTransporter();
  const now = new Date();
  const staleBefore = new Date(now.getTime() - CLAIM_STALE_MS);
  const claimable = and(
    isNull(emailQueue.sentAt),
    lt(emailQueue.attempts, 5),
    or(isNull(emailQueue.lockedAt), lt(emailQueue.lockedAt, staleBefore)),
  );
  const rows = await db.transaction(async (tx) => {
    const candidates = await tx
      .select({ id: emailQueue.id })
      .from(emailQueue)
      .where(claimable)
      .orderBy(asc(emailQueue.createdAt))
      .limit(batchSize)
      .for("update", { skipLocked: true });
    if (!candidates.length) return [];
    return tx
      .update(emailQueue)
      .set({ lockedAt: now })
      .where(and(inArray(emailQueue.id, candidates.map((r) => r.id)), claimable))
      .returning();
  });

  for (const row of rows) {
    try {
      if (!transport) {
        if (env.NODE_ENV !== "production") {
          console.log(`[MAIL dev] ${row.toEmail}: ${row.subject}`);
        } else {
          throw new Error("SMTP nije konfigurisan.");
        }
      } else {
        await transport.sendMail({
          from: env.SMTP_FROM,
          to: row.toEmail,
          subject: row.subject,
          html: row.bodyHtml,
        });
      }
      await db
        .update(emailQueue)
        .set({ sentAt: new Date(), lockedAt: null, error: null })
        .where(eq(emailQueue.id, row.id));
    } catch (error) {
      await db
        .update(emailQueue)
        .set({
          attempts: row.attempts + 1,
          error: String(error).slice(0, 500),
          lockedAt: null,
        })
        .where(eq(emailQueue.id, row.id));
    }
  }
}

/** Čišćenje starih redova (retencija 90 dana). */
export async function pruneEmailQueue() {
  const cutoff = new Date(Date.now() - 90 * 86400000);
  await db.delete(emailQueue).where(lt(emailQueue.createdAt, cutoff));
}

/* ---------------------------------- Šabloni -------------------------------- */

export async function sendPasswordReset(email: string, link: string) {
  const { subject, body } = await render(
    "password_reset",
    "Promena lozinke – Školska biblioteka",
    `<p>Zahtev za promenu lozinke. Kliknite na link: <a href="{{link}}">{{link}}</a></p><p>Link važi 1 sat. Ako niste tražili promenu, ignorirajte ovu poruku.</p>`,
    { link },
  );
  await queueEmail(email, subject, body, "password_reset");
}

/** Pozivnica za novi nalog – korisnik sam bira lozinku, nema privremene lozinke. */
/** Da li je određeni šablon već slat ovom korisniku od zadatog datuma. */
export async function hasRecentEmail(to: string, templateKey: string, since: Date): Promise<boolean> {
  const matches = await db
    .select({ id: emailQueue.id })
    .from(emailQueue)
    .where(and(
      eq(emailQueue.toEmail, to),
      eq(emailQueue.templateKey, templateKey),
      gte(emailQueue.createdAt, since),
    ))
    .limit(1);
  return matches.length > 0;
}

export async function sendGraduateReminder(email: string, name: string, openLoans: number) {
  const { subject, body } = await render(
    "graduate_reminder",
    "Podsetnik za maturente – vraćanje knjiga",
    `<p>Poštovani/a {{name}},</p><p>Kraj školske godine se bliži, a u evidenciji imate {{count}} nerazduženih primeraka. Molimo vas da ih vratite biblioteci pre završetka školovanja.</p>`,
    { name, count: String(openLoans) },
  );
  await queueEmail(email, subject, body, "graduate_reminder");
}

export async function sendUserInvite(email: string, name: string, link: string) {
  const { subject, body } = await render(
    "user_invite",
    "Pozivnica za Školsku biblioteku",
    `<p>Poštovani/a {{name}},</p><p>Kreiran vam je članski nalog u Školskoj biblioteci. Lozinku izaberite sami putem linka: <a href="{{link}}">{{link}}</a></p><p>Link važi 7 dana i može se iskoristiti samo jednom.</p>`,
    { name, link },
  );
  await queueEmail(email, subject, body, "user_invite");
}

export async function sendLoanReminder(email: string, name: string, title: string, due: string) {
  const { subject, body } = await render(
    "loan_reminder",
    "Podsetnik za vraćanje knjige",
    `<p>Poštovani/a {{name}},</p><p>Knjiga „{{title}}“ treba da se vrati {{due}}. Molimo vas da je vratite na vreme.</p>`,
    { name, title, due },
  );
  await queueEmail(email, subject, body, "loan_reminder");
}

export async function sendOverdueNotice(email: string, name: string, title: string, days: string) {
  const { subject, body } = await render(
    "loan_overdue",
    "Knjiga je u kašnjenju",
    `<p>Poštovani/a {{name}},</p><p>Knjiga „{{title}}“ je u kašnjenju {{days}} dana. Molimo vas da je odmah vratite.</p>`,
    { name, title, days },
  );
  await queueEmail(email, subject, body, "loan_overdue");
}

export async function sendReservationReady(email: string, name: string, title: string) {
  const { subject, body } = await render(
    "reservation_ready",
    "Knjiga je spremna za preuzimanje",
    `<p>Poštovani/a {{name}},</p><p>Knjiga „{{title}}“ je dostupna. Imate 3 dana da je preuzmete.</p>`,
    { name, title },
  );
  await queueEmail(email, subject, body, "reservation_ready");
}

export async function sendSecurityAlert(email: string, reason: string) {
  const { subject, body } = await render(
    "security_alert",
    "Bezbednosno upozorenje za vaš nalog",
    `<p>Vaš nalog je {{reason}}. Ako ovo niste uradili, kontaktirajte bibliotekara.</p>`,
    { reason },
  );
  await queueEmail(email, subject, body, "security_alert");
}

export async function sendNewBookNotification(email: string, title: string) {
  const { subject, body } = await render(
    "new_book",
    "Nova knjiga u biblioteci",
    `<p>U biblioteku je stigla knjiga „{{title}}“. Pogledajte katalog.</p>`,
    { title },
  );
  await queueEmail(email, subject, body, "new_book");
}
