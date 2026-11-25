/** GET /api/admin/labels?bookId=... – PDF sa QR/barcode nalepnicama za primerke. */
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bookCopies, books } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireUserWithPermission("catalog:write");
    const url = new URL(req.url);
    const bookId = url.searchParams.get("bookId");
    if (!bookId) return Response.json({ error: "Nedostaje ID knjige." }, { status: 400 });

    const [book] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
    if (!book) return Response.json({ error: "Knjiga nije pronađena." }, { status: 404 });
    const copies = await db
      .select()
      .from(bookCopies)
      .where(eq(bookCopies.bookId, bookId))
      .orderBy(asc(bookCopies.inventoryNumber));
    if (copies.length === 0) return Response.json({ error: "Knjiga nema primeraka." }, { status: 404 });

    // PDF i QR se učitavaju samo kada postoji šta da se štampa.
    const [{ default: PDFDocument }, { default: QRCode }] = await Promise.all([
      import("pdfkit"),
      import("qrcode"),
    ]);
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ size: "A4", margin: 28 });
    doc.on("data", (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

    const cols = 3;
    const rows = 8;
    const cellW = (doc.page.width - 56) / cols;
    const cellH = (doc.page.height - 56) / rows;
    let i = 0;

    for (const copy of copies) {
      if (i > 0 && i % (cols * rows) === 0) doc.addPage();
      const pos = i % (cols * rows);
      const x = 28 + (pos % cols) * cellW;
      const y = 28 + Math.floor(pos / cols) * cellH;
      const qr = await QRCode.toBuffer(`SB17SEP:COPY:${copy.barcode}`, { margin: 0, width: 220 });
      doc.roundedRect(x + 4, y + 4, cellW - 8, cellH - 8, 4).stroke();
      doc.image(qr, x + 12, y + 10, { width: Math.min(cellW - 24, 70) });
      doc.fontSize(7).text(book.title.slice(0, 32), x + 8, y + cellH - 40, { width: cellW - 16, align: "center" });
      doc.fontSize(8).font("Helvetica-Bold").text(copy.barcode, x + 8, y + cellH - 22, { width: cellW - 16, align: "center" });
      doc.fontSize(6).font("Helvetica").text(copy.inventoryNumber, x + 8, y + cellH - 12, { width: cellW - 16, align: "center" });
      i++;
    }
    doc.end();
    const pdf = await done;

    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="nalepnice-${book.id.slice(0, 8)}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
