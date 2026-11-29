/**
 * Članski broj sa kartice/QR koda.
 *
 * QR na članskoj kartici nosi `SB17SEP:<članski broj>`, a baza čuva samo
 * članski broj. Normalizacija se radi na serveru da bi i ručni unos i
 * skeniranje (kamera i USB čitač) radili identično.
 */
const QR_PREFIX = "SB17SEP:";

export function normalizeMemberCode(raw: string): string {
  const trimmed = raw.trim();
  const withoutPrefix = trimmed.toUpperCase().startsWith(QR_PREFIX)
    ? trimmed.slice(QR_PREFIX.length)
    : trimmed;
  return withoutPrefix.trim().toUpperCase();
}

/**
 * Kanonski oblik koji se čuva u bazi. Članski broj je velikim slovima i bez
 * QR prefiksa; tako jedinstvenost i pretraga koriste istu vrednost.
 */
export function canonicalMemberNumber(raw: string | null | undefined): string {
  if (!raw) return "";
  return normalizeMemberCode(raw);
}
