/**
 * Sanitizacija i zaštita od SSRF.
 * - Sadržaj iz spoljnih izvora (ISBN servisi) uvek se čisti pre upisa.
 * - URL-ovi se proveravaju: samo https, bez kredencijala i bez privatnih mreža.
 */
const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|\[?fc|\[?fd|\[?fe80)/i;

/** Uklanja HTML tagove i dekoduje osnovne entitete (opis knjige se prikazuje kao tekst). */
export function stripHtml(value: string | null | undefined): string | null {
  if (!value) return null;
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4000);
}

/**
 * Vraća bezbedan spoljni URL ili null.
 * Ako je `allowedHosts` dat, dozvoljava samo te domene (preporučeno za slike).
 */
export function safeExternalUrl(
  value: string | null | undefined,
  allowedHosts?: string[],
): string | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (PRIVATE_HOST.test(host) || host === "0.0.0.0" || host.endsWith(".local")) return null;
  if (allowedHosts && !allowedHosts.some((h) => host === h || host.endsWith(`.${h}`))) return null;
  return url.toString();
}

/** Zaštita od CSV formula injection pri izvozu. */
export function escapeCsvCell(value: string | number | null | undefined): string {
  let text = value == null ? "" : String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
