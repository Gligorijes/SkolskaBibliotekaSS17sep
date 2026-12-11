/**
 * Lokalni keš korica knjiga.
 *
 * Korice se JEDNOM skinu sa spoljnog izvora (Google Books / Open Library),
 * obrade (sharp → webp, max širina) i sačuvaju lokalno u `data/covers/<bookId>.webp`.
 * Klijent (pregledač učenika) tada više NE kontaktira spoljne domene — nema
 * curenja IP adresa učenika ka Google-u/Open Library-ju i nema velikih slika
 * preko školskog Wi-Fi-ja. Ako skidanje ne uspe, korica ostaje null i prikazuje
 * se deterministički generisana korica (vidi components/book-cover.tsx).
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lookup } from "node:dns/promises";
import { safeExternalUrl } from "./sanitize";

const COVER_DIR = () => join(process.cwd(), "data", "covers");
const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB pre obrade
const FETCH_TIMEOUT_MS = 10_000;
const COVER_WIDTH = 480;

export function localCoverUrl(bookId: string): string {
  return `/api/books/${bookId}/cover`;
}

function localCoverPath(bookId: string): string {
  // bookId je uuid iz baze; ipak, sanitizujemo da ime fajla ne može da izađe iz foldera.
  const safe = /^[a-f0-9-]{36}$/i.test(bookId) ? bookId : null;
  if (!safe) throw new Error("Nevažeći bookId za koricu.");
  return join(COVER_DIR(), `${safe}.webp`);
}

export function hasLocalCover(bookId: string): boolean {
  try {
    return existsSync(localCoverPath(bookId));
  } catch {
    return false;
  }
}

/** Dozvoljeni samo javni IP (bez private/loopback/link-local) — štiti od DNS rebinding-a. */
async function assertResolvesPublic(hostname: string): Promise<void> {
  const records = await lookup(hostname, { all: true });
  if (!records.length) throw new Error("DNS nije razrešio host.");
  const isPublic = (addr: string) => {
    const v4 = addr.split(".").map(Number);
    if (v4.length === 4 && v4.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      const [a, b] = v4;
      return !(a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a === 0);
    }
    // IPv6: odbijamo loopback, link-local, unique-local, unspecified.
    const low = addr.toLowerCase();
    return !(low === "::1" || low.startsWith("fe80") || low.startsWith("fc") || low.startsWith("fd") || low === "::");
  };
  if (!records.every((r) => isPublic(r.address))) {
    throw new Error("Host se razrešuje na privatnu adresu (SSRF).");
  }
}

/**
 * Skida spoljnu koricu i čuva je lokalno. Vraća lokalni URL (`/api/books/<id>/cover`)
 * ili null ako skidanje/obrada nije uspela (pozivalac onda ostavlja coverUrl null).
 */
export async function persistCover(bookId: string, externalUrl: string | null | undefined): Promise<string | null> {
  const url = safeExternalUrl(externalUrl, [
    "covers.openlibrary.org",
    "books.google.com",
    "books.googleusercontent.com",
    "books.google.rs",
    "tehnika.edu.rs",
  ]);
  if (!url) return null;

  try {
    const parsed = new URL(url);
    await assertResolvesPublic(parsed.hostname);

    const res = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: "no-store",
      redirect: "error", // bez redirect-a — svaki hop mora ponovo da prođe proveru
      headers: { "User-Agent": "SkolskaBiblioteka/1.0 (korice knjiga)" },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.startsWith("image/")) return null;

    const buffer = Buffer.from(await res.arrayBuffer());
    if (!buffer.length || buffer.length > MAX_COVER_BYTES) return null;

    // sharp je već zavisnost projekta — obradi sliku (manja, fiksna širina, webp).
    const sharp = (await import("sharp")).default;
    const webp = await sharp(buffer)
      .resize({ width: COVER_WIDTH, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();

    mkdirSync(COVER_DIR(), { recursive: true });
    writeFileSync(localCoverPath(bookId), webp);
    return localCoverUrl(bookId);
  } catch {
    // Bilo koja greška (mreža, DNS, format slike, dozvole) — samo preskoči koricu.
    return null;
  }
}
