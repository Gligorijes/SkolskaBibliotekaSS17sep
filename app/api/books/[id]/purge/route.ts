/**
 * DELETE /api/books/[id]/purge – trajno brisanje jedne knjige iz fonda.
 * Za razliku od `DELETE /api/books/[id]` (otpis) ovde se brišu i primerci,
 * pozajmice, rezervacije, lektira i tagovi. Traži step-up potvrdu.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { books } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { purgeBook } from "@/services/fond";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const user = await requireUserWithPermission("catalog:write");
    const ipHash = hashIp(clientIp(req) ?? undefined);
    const blocked = stepUpResponse(await consumeStepUp(user, {
      operation: "book.purge",
      ipHash,
    }));
    if (blocked) return blocked;

    const { id } = await params;
    const [book] = await db.select({ id: books.id }).from(books).where(eq(books.id, id)).limit(1);
    if (!book) return Response.json({ error: "Knjiga nije pronađena." }, { status: 404 });

    const xf = clientIp(req);
    const result = await purgeBook(id, user.id, hashIp(xf));
    return Response.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}
