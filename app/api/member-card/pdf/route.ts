/** GET /api/member-card/pdf – PDF članske kartice za štampu (A4). */
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { requireAuth } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireAuth();
    const png = await QRCode.toBuffer(`SB17SEP:${user.memberNumber}`, { width: 600, margin: 1 });
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ size: "A4", margin: 40 });
    doc.on("data", (c) => chunks.push(Buffer.from(c)));
    const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

    doc.fontSize(20).text("Srednja skola \"17. septembar\" - Lajkovac");
    doc.fontSize(12).text("CLANSKA KARTICA SKOLSKE BIBLIOTEKE").moveDown();
    doc.fontSize(16).text(`${user.firstName} ${user.lastName}`);
    doc.fontSize(12).text(`Clanski broj: ${user.memberNumber}`);
    if (user.department) doc.text(`Odeljenje: ${user.department}`);
    doc.moveDown();
    doc.image(png, { width: 180 });
    doc.moveDown().fontSize(10).fillColor("#666").text("Prikazite QR kod pri pozajmici knjige.");
    doc.end();

    const pdf = await done;
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="clanska-kartica-${user.memberNumber}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 401 });
  }
}
