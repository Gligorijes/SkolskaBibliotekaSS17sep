/** POST /api/admin/import – analiza/mapiranje/pregled/uvoz knjiga (CSV/XLSX).
 *  GET  /api/admin/import – izvoz kataloga u CSV ili istorija uvoza. */
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { books, auditLogs, importBatches, operationSnapshots } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { analyzeImport, previewImport, bookValuesFromRow, BOOK_IMPORT_FIELDS, type ColumnMapping } from "@/services/import";
import { clientIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const mappingSchema = z.record(z.string(), z.enum(BOOK_IMPORT_FIELDS)).optional();

function parseMapping(raw: string | null): ColumnMapping | undefined {
  if (!raw) return undefined;
  const obj = JSON.parse(raw) as unknown;
  const parsed = mappingSchema.parse(obj);
  return parsed;
}

function csvEscape(value: string | number | null | undefined): string {
  let text = value == null ? "" : String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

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
    const buffer = Buffer.from(await file.arrayBuffer());

    if (mode === "analyze") {
      const analysis = await analyzeImport(buffer, file.name);
      return Response.json(analysis);
    }

    if (mode === "commit") {
      const ipHash = hashIp(clientIp(req) ?? undefined);
      const blocked = stepUpResponse(await consumeStepUp(user, {
        operation: "books.import",
        ipHash,
      }));
      if (blocked) return blocked;
    }

    const mapping = parseMapping(form.get("mapping") as string | null);
    const mappingRecord: Record<string, string> | null = mapping
      ? Object.fromEntries(Object.entries(mapping).filter(([, v]) => Boolean(v))) as Record<string, string>
      : null;
    const preview = await previewImport(buffer, file.name, mapping);

    if (mode !== "commit") {
      return Response.json(preview);
    }

    const onConflict = String(form.get("onConflict") ?? "skip") === "update" ? "update" : "skip";
    type Item = { kind: "inserted"; bookId: string } | { kind: "updated"; bookId: string; before: Record<string, unknown> };
    const items: Item[] = [];
    let inserted = 0;
    let updated = 0;

    await db.transaction(async (tx) => {
      for (const row of preview.valid) {
        const values = bookValuesFromRow(row);
        if (onConflict === "update" && values.isbn) {
          const [existing] = await tx.select().from(books).where(eq(books.isbn, values.isbn)).limit(1);
          if (existing) {
            items.push({
              kind: "updated",
              bookId: existing.id,
              before: {
                title: existing.title, authors: existing.authors, publisher: existing.publisher,
                publishYear: existing.publishYear, isbn: existing.isbn, udk: existing.udk,
                category: existing.category, pages: existing.pages, description: existing.description,
                language: existing.language, searchText: existing.searchText, tags: existing.tags,
              },
            });
            await tx.update(books).set({
              title: values.title,
              authors: values.authors,
              publisher: values.publisher,
              publishYear: values.publishYear,
              isbn: values.isbn,
              udk: values.udk,
              category: values.category,
              pages: values.pages,
              description: values.description,
              language: values.language,
              searchText: values.searchText,
              updatedAt: new Date(),
            }).where(eq(books.id, existing.id));
            updated++;
            continue;
          }
        }

        const [ins] = await tx
          .insert(books)
          .values({ ...values, updatedAt: new Date() })
          .onConflictDoNothing({ target: books.isbn })
          .returning({ id: books.id });
        if (ins) {
          inserted++;
          items.push({ kind: "inserted", bookId: ins.id });
        }
      }

      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const [snap] = await tx.insert(operationSnapshots).values({
        operation: "books_import",
        payload: { fileName: file.name, onConflict, mapping: mappingRecord, items },
        createdBy: user.id,
        expiresAt,
      }).returning({ id: operationSnapshots.id });

      await tx.insert(importBatches).values({
        fileName: file.name.slice(0, 255),
        onConflict,
        totalRows: preview.total,
        insertedCount: inserted,
        updatedCount: updated,
        skippedCount: preview.valid.length - inserted - updated,
        errorCount: preview.errors.length,
        mapping: mappingRecord,
        snapshotId: snap?.id ?? null,
        createdBy: user.id,
        expiresAt,
      });

      await tx.insert(auditLogs).values({
        actorId: user.id,
        action: "books.imported",
        entityType: "books",
        newValue: { total: preview.total, inserted, updated, skipped: preview.valid.length - inserted - updated, errors: preview.errors.length } as never,
      });
    });

    return Response.json({
      ok: true,
      inserted,
      updated,
      skipped: preview.valid.length - inserted - updated,
      errors: preview.errors,
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function GET(req: Request) {
  try {
    await requireUserWithPermission("users:import");
    const url = new URL(req.url);

    if (url.searchParams.get("history") === "1") {
      const rows = await db.select().from(importBatches).orderBy(desc(importBatches.createdAt)).limit(50);
      return Response.json({ batches: rows });
    }

    if (url.searchParams.get("format") !== "csv") {
      return Response.json({ error: "Podržan je samo CSV izvoz ili history=1." }, { status: 400 });
    }

    const rows = await db.select().from(books).orderBy(asc(books.title));
    const header = ["naslov", "autori", "izdavac", "godina", "isbn", "udk", "kategorija", "stranice", "opis", "jezik"];
    const lines = [header.map(csvEscape).join(",")];
    for (const b of rows) {
      let authors = "";
      try {
        authors = (JSON.parse(b.authors) as string[]).join(", ");
      } catch {
        authors = b.authors;
      }
      lines.push(
        [b.title, authors, b.publisher, b.publishYear, b.isbn, b.udk, b.category, b.pages, b.description, b.language]
          .map(csvEscape).join(","),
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
