/** GET /api/isbn?isbn=... – popunjavanje podataka knjige sa Google Books (bez trećih skripti). */
import { requireAuth } from "@/lib/auth";
import { safeExternalUrl, stripHtml } from "@/lib/sanitize";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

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

export async function GET(req: Request) {
  try {
    await requireAuth();
    const url = new URL(req.url);
    const isbn = (url.searchParams.get("isbn") ?? "").replace(/[^0-9Xx-]/g, "").slice(0, 17);
    if (isbn.replace(/-/g, "").length < 10) {
      return Response.json({ error: "Unesite validan ISBN (10 ili 13 cifara)." }, { status: 400 });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let data: { items?: GoogleVolume[] };
    try {
      const res = await fetch(
        `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}`,
        { signal: controller.signal, cache: "no-store" },
      );
      if (!res.ok) throw new Error("Servis nije dostupan.");
      data = (await res.json()) as { items?: GoogleVolume[] };
    } finally {
      clearTimeout(timeout);
    }

    const info = data.items?.[0]?.volumeInfo;
    if (!info) return Response.json({ found: false });

    const yearRaw = info.publishedDate?.slice(0, 4) ?? "";
    const year = /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : null;
    const isbn13 = info.industryIdentifiers?.find((i) => i.type === "ISBN_13")?.identifier ?? isbn;
    const coverRaw = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail;
    const coverUrl = safeExternalUrl(
      coverRaw?.replace(/^http:\/\//, "https://"),
      ["books.google.com", "books.googleusercontent.com", "books.google.rs"],
    );

    return Response.json({
      found: true,
      book: {
        title: stripHtml(info.title) ?? "",
        subtitle: stripHtml(info.subtitle) ?? null,
        authors: (info.authors ?? []).map((a) => stripHtml(a) ?? "").filter(Boolean),
        publisher: stripHtml(info.publisher) ?? null,
        publishYear: year,
        isbn: isbn13,
        pages: typeof info.pageCount === "number" ? info.pageCount : null,
        category: info.categories?.[0] ? stripHtml(info.categories[0]) : null,
        description: stripHtml(info.description),
        coverUrl,
        language: info.language ?? null,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
