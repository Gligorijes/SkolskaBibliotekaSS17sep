/** GET /api/isbn?isbn=... – popunjavanje podataka knjige po ISBN-u (lokalni registar, Google Books, Open Library).
 *  Samo za osoblje: poziva spoljne servise (Google Books/Open Library), pa ne sme biti dostupan svakom učeniku. */
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { isStaffRole } from "@/lib/staff-area";
import { normalizeIsbn, resolveIsbn, lookupLocalIsbn } from "@/lib/isbn-metadata";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

// In-memory cache za OpenLibrary rezultate (TTL 24h)
const isbnCache = new Map<string, { data: Awaited<ReturnType<typeof resolveIsbn>>; expires: number }>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    // Samo bibliotekar/admin — učenici nemaju šta da traže po ISBN-u u katalogu
    // (koriste običnu pretragu), a spoljni pozivi koštaju rate limit third-party-ja.
    if (!isStaffRole(user.role)) {
      return Response.json({ error: "Nemaš ovlašćenje za pretragu po ISBN-u." }, { status: 403 });
    }
    const limited = rateLimitResponse(rateLimit(`isbn:${user.id}`, 30, 60_000));
    if (limited) return limited;

    const url = new URL(req.url);
    const raw = url.searchParams.get("isbn") ?? "";
    const isbn = normalizeIsbn(raw);
    if (!isbn) {
      return Response.json({ error: "Unesite validan ISBN (10 ili 13 cifara)." }, { status: 400 });
    }

    // 1. Lokalni registar (bez cache-a, mali je)
    const local = lookupLocalIsbn(isbn);
    if (local) return Response.json({ found: true, book: local });

    // 2. Cache za spoljne servise
    const now = Date.now();
    const cached = isbnCache.get(isbn);
    if (cached && cached.expires > now) {
      return respondFromResult(cached.data);
    }

    // 3. Pozovi spoljne servise
    const result = await resolveIsbn(isbn);
    if (result.status === "found" || result.status === "not_found") {
      isbnCache.set(isbn, { data: result, expires: now + CACHE_TTL_MS });
    }
    // Ne keširamo greške (429, mrežne greške) – sledeći put pokušaj ponovo

    return respondFromResult(result);
  } catch (error) {
    return apiError(error);
  }
}

function respondFromResult(
  result: Awaited<ReturnType<typeof resolveIsbn>>,
): Response {
  if (result.status === "error") {
    return Response.json({ error: result.message }, { status: result.httpStatus ?? 503 });
  }
  if (result.status === "not_found") {
    return Response.json({ found: false });
  }
  return Response.json({ found: true, book: result.book });
}
