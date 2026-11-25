/** GET /api/admin/graduates/potvrda?userId=... – potvrda o razduženju (PDF). */
import { and, count, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { loans, users } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { toLatin } from "@/lib/translit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

function ascii(text: string): string {
  return toLatin(text)
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export async function GET(req: Request) {
  try {
    await requireUserWithPermission("reports:read");
    const id = new URL(req.url).searchParams.get("userId") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return Response.json({ error: "Neispravan identifikator." }, { status: 400 });
    }
    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!user) return Response.json({ error: "Korisnik nije pronađen." }, { status: 404 });
    if (!["graduate", "archived", "anonymized", "withdrawn"].includes(user.accountStatus)) {
      return Response.json({ error: "Potvrda se izdaje samo bivšim učenicima." }, { status: 409 });
    }
    const [{ value: openLoans }] = await db
      .select({ value: count() })
      .from(loans)
      .where(and(eq(loans.userId, id), isNull(loans.returnedAt)));
    if (openLoans > 0) {
      return Response.json(
        { error: "Korisnik ima nerazdužene knjige. Potvrda se ne može izdati." },
        { status: 409 },
      );
    }

    const { default: PDFDocument } = await import("pdfkit");
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({
      size: "A4",
      margin: 56,
      info: {
        Title: "Potvrda o razduzenju - SB17SEP",
        Author: "Skolska biblioteka 17. septembar",
      },
    });
    doc.on("data", (c) => chunks.push(Buffer.from(c)));
    const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

    doc.fontSize(10).fillColor("#555555").text("SREDNJA SKOLA 17. SEPTEMBAR - LAJKOVAC", { align: "center" });
    doc.moveDown(2);
    doc.fontSize(18).fillColor("#11253f").text("POTVRDA O RAZDUZENJU", { align: "center" });
    doc.moveDown(1.5);
    doc.fontSize(12).fillColor("#222222");
    doc.text(ascii(`Ime i prezime: ${user.firstName} ${user.lastName}`));
    doc.text(ascii(`Clanski broj: ${user.memberNumber}`));
    doc.text(ascii(`Datum izdavanja: ${new Date().toLocaleDateString("sr-RS")}`));
    doc.moveDown(1.5);
    doc.text(
      ascii(
        "Potvrdjujemo da je navedeni clan izmirio sve obaveze prema skolskoj biblioteci i da nema nerazduzenih primeraka na dan izdavanja ove potvrde.",
      ),
      { align: "justify" },
    );
    doc.moveDown(3);
    doc.text(ascii("Bibliotekar"), { align: "right" });
    doc.moveDown(4);
    doc.fontSize(9).fillColor("#777777").text("Dokument je generisan elektronski iz evidencije skolske biblioteke.", {
      align: "center",
    });
    doc.end();
    const pdf = await done;
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="potvrda-razduzenje-${user.memberNumber}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
