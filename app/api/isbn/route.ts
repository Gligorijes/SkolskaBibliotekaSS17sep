/** GET /api/isbn?isbn=... – popunjavanje podataka knjige po ISBN-u (lokalni registar, Google Books, Open Library). */
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { normalizeIsbn, resolveIsbn } from "@/lib/isbn-metadata";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    await requireAuth();
    const url = new URL(req.url);
    const raw = url.searchParams.get("isbn") ?? "";
    const isbn = normalizeIsbn(raw);
    if (!isbn) {
      return Response.json({ error: "Unesite validan ISBN (10 ili 13 cifara)." }, { status: 400 });
    }

    const result = await resolveIsbn(isbn);
    if (result.status === "error") {
      return Response.json({ error: result.message }, { status: result.httpStatus ?? 503 });
    }
    if (result.status === "not_found") {
      return Response.json({ found: false });
    }
    return Response.json({ found: true, book: result.book });
  } catch (error) {
    return apiError(error);
  }
}
