/**
 * Sanitizacija i zaštita od SSRF.
 * - Sadržaj iz spoljnih izvora (ISBN servisi) uvek se čisti pre upisa.
 * - URL-ovi se proveravaju: samo https, bez kredencijala i bez privatnih mreža.
 */
const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|\[?fc|\[?fd|\[?fe80)/i;

/** Decimalni/oktalni IP literali (npr. http://2130706433/) takođe pokazuju na localhost. */
function isPrivateIpLiteral(host: string): boolean {
  const bare = host.replace(/^\[|\]$/g, "");
  if (!/^[0-9.]+$/.test(bare)) return false;
  const parts = bare.split(".");
  if (parts.length > 4 || parts.some((p) => !/^[0-7]+$/.test(p) && !/^\d+$/.test(p))) return true;
  const nums = parts.map((p) => (/^0[0-7]+$/.test(p) ? parseInt(p, 8) : Number(p)));
  if (nums.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) {
    // Jedan broj = 32-bitni IP; proveri poslednji oktet.
    const value = Number(bare);
    if (!Number.isFinite(value)) return true;
    const octets = [
      (value >>> 24) & 255,
      (value >>> 16) & 255,
      (value >>> 8) & 255,
      value & 255,
    ];
    return isPrivateIpLiteral(octets.join("."));
  }
  const [a, b] = nums;
  return (
    a === 127 ||
    a === 10 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 192 && b === 168) ||
    (a === 172 && b !== undefined && b >= 16 && b <= 31)
  );
}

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
  if (PRIVATE_HOST.test(host) || isPrivateIpLiteral(host) || host === "0.0.0.0" || host.endsWith(".local")) return null;
  if (allowedHosts && !allowedHosts.some((h) => host === h || host.endsWith(`.${h}`))) return null;
  return url.toString();
}

/** Zaštita od CSV formula injection pri izvozu. */
export function escapeCsvCell(value: string | number | null | undefined): string {
  let text = value == null ? "" : String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
