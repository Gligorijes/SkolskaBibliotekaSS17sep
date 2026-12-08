/** POST /api/loans/return – razduženje skeniranjem barkoda primerka. */
import { z } from "zod";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { books, bookCopies, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { returnLoan, LoanError } from "@/services/loans";
import { can } from "@/lib/rbac";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";

const schema = z.object({ barcode: z.string().min(3).max(64) });

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    if (!can(user.role, "loan:return")) {
      return Response.json({ error: "Nemaš ovlašćenje za razduženje." }, { status: 403 });
    }
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = schema.safeParse(bodyResult.data);
    if (!parsed.success) return Response.json({ error: "Skeniraj barkod primerka." }, { status: 400 });
    const xf = clientIp(req);
    const result = await returnLoan(parsed.data.barcode, user, hashIp(xf));

    const [copy] = await db.select().from(bookCopies).where(eq(bookCopies.barcode, parsed.data.barcode)).limit(1);
    let title = "";
    let borrower = "";
    if (copy) {
      const [book] = await db.select().from(books).where(eq(books.id, copy.bookId)).limit(1);
      title = book?.title ?? "";
      const [u] = await db.select().from(users).where(eq(users.id, result.loan.userId)).limit(1);
      borrower = u ? `${u.firstName} ${u.lastName}` : "";
    }
    return Response.json({ ...result, title, borrower });
  } catch (error) {
    if (error instanceof LoanError) return Response.json({ error: error.message }, { status: error.status });
    return apiError(error);
  }
}
