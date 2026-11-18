/** POST /api/admin/import – uvoz knjiga iz CSV/XLSX (preview + potvrda).
 *  GET  /api/admin/import – izvoz kataloga u CSV (zaštićen od formula injection). */
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { books, auditLogs } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { hasRecentStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { previewImport } from "@/services/import";
import { searchKey } from "@/lib/translit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

export async function POST(req: Request) {
  try {
    const user = await requireUserWithPermission("users:import");
    const form = await req.formData();
    const file = form.get("file");
    const mode = String(form.get("mode") ?? "preview");
    if (!(file instanceof File)) {
      return Response.json({ error: "Izaberite CSV ili XLSX fajl." }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return Response.json({ error: "Fajl je prevelik (maksimalno 5 MB)." }, { status: 400 });
    }
    if (mode === "commit") {
      const blocked = stepUpResponse(await hasRecentStepUp(user));
      if (blocked) return blocked;
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const preview = await previewImport(buffer, file.name);
    if (mode !== "commit") {
      return Response.json(preview);
    }

    let inserted = 0;
    for (const row of preview.valid) {
      await db
        .insert(books)
        .values({
          title: row.title,
          authors: JSON.stringify(
            row.authors
              .split(/[,;]|\s+i\s+/i)
              .map((a) => a.trim())
              .filter(Boolean),
          ),
          publisher: row.publisher || null,
          publishYear: row.publishYear ?? null,
          isbn: row.isbn || null,
          udk: row.udk || null,
          category: row.category || null,
          pages: row.pages ?? null,
          description: row.description || null,
          language: row.language || "srpski",
          tags: "[]",
          searchText: searchKey([row.title, row.authors, row.publisher ?? ""].join(" ")),
        })
        .onConflictDoNothing({ target: books.isbn })
        .returning({ id: books.id })
        .then((res) => {
          if (res.length > 0) inserted++;
        });
    }
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "books.imported",
      entityType: "books",
      newValue: { total: preview.total, inserted, errors: preview.errors.length } as never,
    });
    return Response.json({ ok: true, inserted, skipped: preview.valid.length - inserted, errors: preview.errors });
  } catch (error) {
    return apiError(error);
  }
}

function escapeCsv(value: string | number | null | undefined): string {
  let text = value == null ? "" : String(value);
  // Zaštita od CSV formula injection pri izvozu.
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(req: Request) {
  try {
    await requireUserWithPermission("users:import");
    const url = new URL(req.url);
    if (url.searchParams.get("format") !== "csv") {
      return Response.json({ error: "Podržan je samo CSV izvoz." }, { status: 400 });
    }
    const rows = await db.select().from(books).orderBy(asc(books.title));
    const header = ["naslov", "autori", "izdavac", "godina", "isbn", "udk", "kategorija", "stranice", "opis", "jezik"];
    const lines = [header.map(escapeCsv).join(",")];
    for (const b of rows) {
      let authors = "";
      try {
        authors = (JSON.parse(b.authors) as string[]).join(", ");
      } catch {
        authors = b.authors;
      }
      lines.push(
        [
          b.title, authors, b.publisher, b.publishYear, b.isbn, b.udk,
          b.category, b.pages, b.description, b.language,
        ].map(escapeCsv).join(","),
      );
    }
    return new Response("\uFEFF" + lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="katalog-biblioteke.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
