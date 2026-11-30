/** GET /api/member-card/pdf – PDF članske kartice za štampu (A4). */
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import type { Role } from "@/db/schema";
import { toLatin } from "@/lib/translit";

export const runtime = "nodejs";

const roleLabels: Record<Role, string> = {
  student: "Ucenik",
  teacher: "Nastavnik",
  librarian: "Bibliotekar",
  admin: "Administrator",
};

/** PDFKit ugrađeni fontovi nemaju srpska slova – za štampu koristimo ASCII. */
function ascii(text: string): string {
  return toLatin(text)
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export async function GET() {
  try {
    const user = await requireAuth();
    // Teške biblioteke se učitavaju tek za autentifikovani zahtev za PDF.
    const [{ default: PDFDocument }, { default: QRCode }] = await Promise.all([
      import("pdfkit"),
      import("qrcode"),
    ]);
    const png = await QRCode.toBuffer(`SB17SEP:${user.memberNumber}`, { width: 600, margin: 1 });
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({
      size: "A4",
      margin: 0,
      info: { Title: "Clanska kartica - SB17SEP", Author: "Skolska biblioteka 17. septembar" },
    });
    doc.on("data", (c) => chunks.push(Buffer.from(c)));
    const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

    const pageW = doc.page.width;
    const m = 40;
    const w = pageW - m * 2;

    // Zaglavlje u bojama školskog logotipa (mornarsko-plava + tirkiz).
    doc.rect(0, 0, pageW, 150).fill("#112d5e");
    doc.rect(0, 146, pageW, 4).fill("#00c0c0");
    doc.fillColor("#4fdfdf").font("Helvetica-Bold").fontSize(11)
      .text('SREDNJA SKOLA "17. SEPTEMBAR" - LAJKOVAC', m, 46, { width: w, align: "center", characterSpacing: 1 });
    doc.fillColor("#ffffff").fontSize(26)
      .text("CLANSKA KARTICA", m, 72, { width: w, align: "center", characterSpacing: 2 });
    doc.fillColor("#b6c4da").font("Helvetica").fontSize(10)
      .text("SKOLSKA BIBLIOTEKA", m, 112, { width: w, align: "center", characterSpacing: 3 });

    // Telo kartice.
    const x = m;
    const y = 200;
    const h = 400;
    doc.roundedRect(x + 3, y + 6, w, h, 18).fill("#eaeff7");
    doc.roundedRect(x, y, w, h, 18).fillAndStroke("#ffffff", "#d7e0ee");

    doc.rect(x + 26, y + 30, 52, 4).fill("#00c0c0");
    doc.fillColor("#18223a").font("Helvetica-Bold").fontSize(24)
      .text(ascii(`${user.firstName} ${user.lastName}`), x + 26, y + 52, { width: 290 });

    const detalji = [
      roleLabels[user.role],
      user.grade ? `${user.grade}. razred` : "",
      user.department ? `Odeljenje ${user.department}` : "",
    ].filter(Boolean).map(ascii).join("  |  ");
    doc.fillColor("#5b6c88").font("Helvetica").fontSize(11)
      .text(detalji, x + 26, y + 88, { width: 290 });

    doc.fillColor("#b45309").font("Helvetica-Bold").fontSize(8)
      .text("CLANSKI BROJ", x + 26, y + 170, { characterSpacing: 1.5 });
    doc.fillColor("#18223a").font("Courier-Bold").fontSize(22)
      .text(user.memberNumber, x + 26, y + 186, { characterSpacing: 1 });

    // QR uvek na beloj pozadini (bez dodatnog okvira koji bi smetao skeneru).
    const qrSize = 168;
    const qrX = x + w - qrSize - 26;
    const qrY = y + 120;
    doc.roundedRect(qrX - 8, qrY - 8, qrSize + 16, qrSize + 16, 12).fillAndStroke("#ffffff", "#eaeff7");
    doc.image(png, qrX, qrY, { width: qrSize, height: qrSize });
    doc.fillColor("#5b6c88").font("Helvetica").fontSize(8)
      .text("Skenirajte pri pozajmici", qrX - 20, qrY + qrSize + 20, { width: qrSize + 40, align: "center" });

    // Donja traka, isečena po zaobljenim uglovima kartice.
    doc.save();
    doc.roundedRect(x, y, w, h, 18).clip();
    doc.rect(x, y + h - 46, w, 46).fill("#112d5e");
    doc.restore();
    doc.fillColor("#4fdfdf").font("Helvetica-Bold").fontSize(9)
      .text("SB17SEP   |   SKOLSKA BIBLIOTEKA   |   LAJKOVAC", x, y + h - 30, { width: w, align: "center", characterSpacing: 1 });

    doc.fillColor("#5b6c88").font("Helvetica").fontSize(10)
      .text("Prikazite QR kod bibliotekaru pri pozajmici knjige.", m, 630, { width: w, align: "center" });
    doc.fillColor("#7e90ad").fontSize(9)
      .text("Kartica je licna i ne sme se ustupati drugoj osobi.", m, 650, { width: w, align: "center" });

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
    return apiError(error);
  }
}
