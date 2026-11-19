/**
 * Normalizacija ISBN-a, lokalni registar i dohvat metapodataka knjiga.
 *
 * Javni servisi ne pokrivaju sva domaća izdanja, pa školska biblioteka održava
 * i mali lokalni registar (kanonski ISBN-13, bez crtica).
 */
import { safeExternalUrl, stripHtml } from "@/lib/sanitize";

export type IsbnSource = "local" | "google" | "openlibrary";

export interface IsbnBook {
  title: string;
  subtitle: string | null;
  authors: string[];
  publisher: string | null;
  publishYear: number | null;
  isbn: string;
  pages: number | null;
  category: string | null;
  description: string | null;
  coverUrl: string | null;
  language: string | null;
  source: IsbnSource;
}

export type IsbnResolveResult =
  | { status: "found"; book: IsbnBook }
  | { status: "not_found" }
  | { status: "error"; message: string; httpStatus?: number };

/** ISBN-10 → ISBN-13 (prefix 978, kontrolna cifra po modulu 10). */
export function isbn10To13(isbn10: string): string | null {
  if (!/^\d{9}[\dX]$/i.test(isbn10)) return null;
  const body = `978${isbn10.toUpperCase().slice(0, 9)}`;
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) {
    sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return `${body}${(10 - (sum % 10)) % 10}`;
}

/**
 * Vraća kanonski ISBN-13 ili null. Uklanja crtice, razmake i druge separatore;
 * podržava i ISBN-10 sa završnim slovom X.
 */
export function normalizeIsbn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const clean = raw.toUpperCase().replace(/[^0-9X]/g, "");
  if (/^\d{13}$/.test(clean)) return clean;
  if (/^\d{9}[\dX]$/.test(clean)) return isbn10To13(clean);
  return null;
}

type LocalEntry = Omit<IsbnBook, "source">;

/** Registar izdanja za koja javni API-ji nemaju podatak (proširivo). */
const LOCAL_CATALOG: Record<string, LocalEntry> = {
  "9788674704332": {
    title: "Prokleta avlija",
    subtitle: null,
    authors: ["Ivo Andrić"],
    publisher: "Nova knjiga",
    publishYear: 2014,
    isbn: "9788674704332",
    pages: null,
    category: null,
    description: null,
    coverUrl: null,
    language: "srpski",
  },
};

export function lookupLocalIsbn(isbn13: string): IsbnBook | null {
  const entry = LOCAL_CATALOG[isbn13];
  return entry ? { ...entry, source: "local" } : null;
}

interface GoogleVolume {
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
    pageCount?: number;
    categories?: string[];
    description?: string;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    language?: string;
  };
}

function parseYear(date: string | undefined): number | null {
  const raw = date?.slice(0, 4) ?? "";
  return /^\d{4}$/.test(raw) ? Number(raw) : null;
}

function parseGoogleBook(info: NonNullable<GoogleVolume["volumeInfo"]>, fallbackIsbn: string): IsbnBook {
  const isbn13 = info.industryIdentifiers?.find((i) => i.type === "ISBN_13")?.identifier ?? fallbackIsbn;
  const coverRaw = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail;
  const coverUrl = safeExternalUrl(coverRaw?.replace(/^http:\/\//, "https://"), [
    "books.google.com",
    "books.googleusercontent.com",
    "books.google.rs",
  ]);
  return {
    title: stripHtml(info.title) ?? "",
    subtitle: stripHtml(info.subtitle) ?? null,
    authors: (info.authors ?? []).map((a) => stripHtml(a) ?? "").filter(Boolean),
    publisher: stripHtml(info.publisher) ?? null,
    publishYear: parseYear(info.publishedDate),
    isbn: normalizeIsbn(isbn13) ?? fallbackIsbn,
    pages: typeof info.pageCount === "number" ? info.pageCount : null,
    category: info.categories?.[0] ? (stripHtml(info.categories[0]) ?? null) : null,
    description: stripHtml(info.description),
    coverUrl,
    language: info.language ?? null,
    source: "google",
  };
}

interface OpenLibraryBook {
  title?: string;
  subtitle?: string;
  authors?: Array<{ name?: string }>;
  publishers?: Array<{ name?: string }>;
  publish_date?: string;
  number_of_pages?: number;
  subjects?: Array<{ name?: string }>;
  cover?: { large?: string; medium?: string; small?: string };
  identifiers?: { isbn_13?: string[]; isbn_10?: string[] };
}

function parseOpenLibraryBook(info: OpenLibraryBook, fallbackIsbn: string): IsbnBook | null {
  const title = stripHtml(info.title) ?? "";
  if (!title) return null;
  const coverRaw = info.cover?.large ?? info.cover?.medium ?? info.cover?.small;
  const coverUrl = safeExternalUrl(coverRaw, ["covers.openlibrary.org"]);
  const id13 = info.identifiers?.isbn_13?.[0];
  return {
    title,
    subtitle: stripHtml(info.subtitle) ?? null,
    authors: (info.authors ?? []).map((a) => stripHtml(a.name) ?? "").filter(Boolean),
    publisher: stripHtml(info.publishers?.[0]?.name) ?? null,
    publishYear: parseYear(info.publish_date?.match(/\d{4}/)?.[0]),
    isbn: normalizeIsbn(id13) ?? fallbackIsbn,
    pages: typeof info.number_of_pages === "number" ? info.number_of_pages : null,
    category: info.subjects?.[0]?.name ? (stripHtml(info.subjects[0].name) ?? null) : null,
    description: null,
    coverUrl,
    language: null,
    source: "openlibrary",
  };
}

async function fetchWithTimeout(
  fetcher: typeof fetch,
  url: string,
  ms = 5000,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    return await fetcher(url, { signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchGoogleIsbn(
  isbn13: string,
  fetcher: typeof fetch = fetch,
): Promise<IsbnResolveResult> {
  try {
    const res = await fetchWithTimeout(
      fetcher,
      `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn13)}`,
    );
    if (res.status === 429) {
      return {
        status: "error",
        httpStatus: 503,
        message:
          "Servis za pretragu po ISBN-u je privremeno nedostupan zbog ograničenja. Unesite podatke ručno.",
      };
    }
    if (!res.ok) return { status: "not_found" };
    const data = (await res.json()) as { items?: GoogleVolume[] };
    const info = data.items?.[0]?.volumeInfo;
    if (!info?.title) return { status: "not_found" };
    return { status: "found", book: parseGoogleBook(info, isbn13) };
  } catch {
    return { status: "not_found" };
  }
}

export async function fetchOpenLibraryIsbn(
  isbn13: string,
  fetcher: typeof fetch = fetch,
): Promise<IsbnResolveResult> {
  try {
    const res = await fetchWithTimeout(
      fetcher,
      `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn13)}&jscmd=data&format=json`,
    );
    if (!res.ok) return { status: "not_found" };
    const data = (await res.json()) as Record<string, OpenLibraryBook | undefined>;
    const info = data[`ISBN:${isbn13}`];
    if (!info) return { status: "not_found" };
    const book = parseOpenLibraryBook(info, isbn13);
    return book ? { status: "found", book } : { status: "not_found" };
  } catch {
    return { status: "not_found" };
  }
}

/**
 * Rešava ISBN preko lokalnog registra, pa Google Books, pa Open Library.
 * Za neispravan format vraća grešku 400.
 */
export async function resolveIsbn(
  raw: string,
  fetcher: typeof fetch = fetch,
): Promise<IsbnResolveResult> {
  const isbn = normalizeIsbn(raw);
  if (!isbn) {
    return { status: "error", httpStatus: 400, message: "Unesite validan ISBN (10 ili 13 cifara)." };
  }

  const local = lookupLocalIsbn(isbn);
  if (local) return { status: "found", book: local };

  const google = await fetchGoogleIsbn(isbn, fetcher);
  if (google.status === "found") return google;
  // Pri 429 (kvota) ne pokušavamo dalje – javni servisi mogu biti nedostupni,
  // a korisnik dobija jasnu poruku i može da unese podatke ručno.
  if (google.status === "error") return google;

  const openLibrary = await fetchOpenLibraryIsbn(isbn, fetcher);
  if (openLibrary.status === "found") return openLibrary;

  return { status: "not_found" };
}
