/** GET /api/my-data – svi podaci koje sistem čuva o prijavljenom korisniku (ZZPL čl. 15). */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, loans, reservations, purchaseSuggestions, bookCopies, books, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireAuth();
    const loanRows = await db
      .select({ loan: loans, title: books.title })
      .from(loans)
      .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
      .innerJoin(books, eq(bookCopies.bookId, books.id))
      .where(eq(loans.userId, user.id));
    const reservationsRows = await db.select().from(reservations).where(eq(reservations.userId, user.id));
    const suggestions = await db.select().from(purchaseSuggestions).where(eq(purchaseSuggestions.userId, user.id));
    const audit = await db.select().from(auditLogs).where(eq(auditLogs.actorId, user.id)).limit(200);

    const payload = {
      izvod: "Podaci koje sistem čuva o vama",
      datumIzvoza: new Date().toISOString(),
      licniPodaci: {
        ime: user.firstName,
        prezime: user.lastName,
        email: user.email,
        razred: user.grade,
        odeljenje: user.department,
        obrazovniProfilId: user.profileId,
        clanskiBroj: user.memberNumber,
        kreiran: user.createdAt,
      },
      pozajmice: loanRows.map((r) => ({
        nazivKnjige: r.title,
        datumPozajmice: r.loan.loanedAt,
        rok: r.loan.dueAt,
        datumVracanja: r.loan.returnedAt,
      })),
      rezervacije: reservationsRows,
      predlozi: suggestions,
      evidencijaPrijava: audit.map((a) => ({ radnja: a.action, vreme: a.createdAt })),
      napomena: "JMBG, adresa, telefon i podaci o roditeljima se ne čuvaju.",
    };

    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="moji-podaci-${user.memberNumber}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 401 });
  }
}
