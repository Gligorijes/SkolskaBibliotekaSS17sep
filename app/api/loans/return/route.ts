/** POST /api/loans/return – razduženje skeniranjem barkoda primerka. */
import { z } from "zod";
import { db } from "@/db";
import { books, bookCopies, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth";
import { returnLoan, LoanError } from "@/services/loans";
import { can } from "@/lib/rbac";
import { hashIp } from "@/lib/crypto";

const schema = z.object({ barcode: z.string().min(3).max(64) });

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    if (!can(user.role, "loan:return")) {
      return Response.json({ error: "Nemaš ovlašćenje za razduženje." }, { status: 403 });
    }
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return Response.json({ error: "Skeniraj barkod primerka." }, { status: 400 });
    const xf = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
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
    const status = (error as Error & { status?: number }).status ?? 500;
    return Response.json({ error: (error as Error).message }, { status });
  }
}
