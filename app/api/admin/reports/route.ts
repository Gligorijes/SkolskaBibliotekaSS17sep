/** GET /api/admin/reports?format=csv – izvoz pozajmica (bez osetljivih podataka). */
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { loans, bookCopies, books } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { escapeCsvCell } from "@/lib/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireUserWithPermission("reports:read");
    const url = new URL(req.url);
    if (url.searchParams.get("format") !== "csv") {
      return Response.json({ error: "Podržan je samo CSV izvoz." }, { status: 400 });
    }
    const rows = await db
      .select({
        borrowedAt: loans.loanedAt,
        dueAt: loans.dueAt,
        returnedAt: loans.returnedAt,
        title: books.title,
        inventoryNumber: bookCopies.inventoryNumber,
      })
      .from(loans)
      .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
      .innerJoin(books, eq(bookCopies.bookId, books.id))
      .orderBy(desc(loans.loanedAt))
      .limit(10000);

    const lines = [["datum_pozajmice", "rok", "datum_vracanja", "knjiga", "inventarni_broj"].map(escapeCsvCell).join(",")];
    for (const r of rows) {
      lines.push(
        [
          r.borrowedAt.toISOString().slice(0, 10),
          r.dueAt.toISOString().slice(0, 10),
          r.returnedAt?.toISOString().slice(0, 10) ?? "",
          r.title,
          r.inventoryNumber,
        ].map(escapeCsvCell).join(","),
      );
    }
    return new Response("\uFEFF" + lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="izvestaj-pozajmice.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
