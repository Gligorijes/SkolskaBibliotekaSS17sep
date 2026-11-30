/**
 * Audit je APPEND-ONLY ( aplikacioni rola nema UPDATE/DELETE nad audit_logs ),
 * pa se lični podaci moraju ukloniti pre upisa, ne kasnije.
 *
 * `auditValue` rekurzivno maskira email adrese, članske brojeve, telefone,
 * token-e i dugačke brojeve iz slobodnog teksta i ograničava veličinu
 * zapisa. Koristi se na svakom mestu gde se u audit upisuje korisnički
 * kontrolisan sadržaj (opisi knjiga, napomene, imena fajlova, razlozi…).
 */
const MAX_STRING = 500;
const MAX_ARRAY = 50;
const MAX_KEYS = 50;
const MAX_DEPTH = 6;

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const MEMBER = /(?:\bSB17SEP:)?\b(?:UC|UC\d?|NA|NB|NN)-\d{3,6}\b/gi;
const PHONE = /(?:\+381|0)(?:[\s.-]?\d){8,12}\b/g;
const SECRET = /\b(?:sk_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{16,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g;
/** Imena uz eksplicitnu oznaku (ime/prezime/učenik/korisnik...) u slobodnom tekstu. */
const PERSON_NAME = /\b(ime|prezime|korisnik|učenik|ucenik|student|nastavnik|bibliotekar|podnosilac|poštovani(?:\/a)?|postovani(?:\/a)?)\s*[:=]?\s*([\p{Lu}][\p{Ll}'’-]{1,}(?:\s+[\p{Lu}][\p{Ll}'’-]{1,})?)/giu;
const PERSONAL_KEY = /^(?:first_?name|last_?name|full_?name|name|ime|prezime|ime_i_prezime)$/i;

function redactText(value: string): string {
  let out = value
    .replace(EMAIL, "[email]")
    .replace(MEMBER, "[članski broj]")
    .replace(PHONE, "[telefon]")
    .replace(SECRET, "[tajna]")
    .replace(PERSON_NAME, (_match, label: string) => `${label}: [ime]`);
  if (out.length > MAX_STRING) out = `${out.slice(0, MAX_STRING)}…[skraćeno]`;
  return out;
}

/** Vrednost bezbedna za JSONB kolone `old_value` / `new_value`. */
export function auditValue(value: unknown, depth = 0): unknown {
  if (value == null || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return redactText(value);
  if (value instanceof Date) return value.toISOString();
  if (depth >= MAX_DEPTH) return "[dubina]";

  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY).map((item) => auditValue(item, depth + 1));
  }

  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    let count = 0;
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (count >= MAX_KEYS) {
        out["..."] = "[skraćeno]";
        break;
      }
      count += 1;
      // Ključevi su uglavnom imena kolena; ni oni ne smeju da nose PII.
      const safeKey = redactText(key);
      out[safeKey] = PERSONAL_KEY.test(key) && typeof item === "string"
        ? "[ime]"
        : auditValue(item, depth + 1);
    }
    return out;
  }

  return "[nepodržano]";
}

/** Drizzle JSONB kolona očekuje `never`; helper to vraća već očišćenu vrednost. */
export function auditJson(value: unknown): never {
  return auditValue(value) as never;
}
