/**
 * POST /api/loans – izdavanje skeniranjem (članska kartica + barkod).
 * GET  /api/loans – sopstvene pozajmice (učenik) / sve (bibliotekar).
 */
import { and, desc, eq, isNull, sql, count } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { loans, bookCopies, books, users } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { loanSchema } from "@/lib/validation";
import { issueLoan, LoanError } from "@/services/loans";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { can, canIssueLoansForOthers } from "@/lib/rbac";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { canonicalMemberNumber } from "@/lib/member-code";
import { getSetting } from "@/services/settings";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    if (!can(user.role, "loan:create")) {
      return Response.json({ error: "Nemaš ovlašćenje za izdavanje knjiga." }, { status: 403 });
    }
    const limited = rateLimitResponse(rateLimit(`loans:create:${user.id}`, 30, 60_000));
    if (limited) return limited;

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = loanSchema.safeParse(bodyResult.data);
    if (!parsed.success) return Response.json({ error: "Skeniraj člansku karticu i barkod primerka." }, { status: 400 });

    const selfCheckout = !canIssueLoansForOthers(user.role);
    if (selfCheckout) {
      // Prekidač: admin može potpuno onemogućiti samopozajmicu (podešavanje
      // self_checkout_enabled=0 u admin podešavanjima).
      const enabled = await getSetting("self_checkout_enabled", "1");
      if (String(enabled) === "0") {
        return Response.json({ error: "Samopozajmica je trenutno onemogućena. Obratite se bibliotekaru." }, { status: 403 });
      }
      if (canonicalMemberNumber(parsed.data.memberNumber) !== canonicalMemberNumber(user.memberNumber)) {
        // Ne otkrivamo da li tuđa članska kartica postoji.
        return Response.json({ error: "Samopozajmicom možeš da koristiš samo svoju člansku karticu." }, { status: 403 });
      }
      // Provera prisustva: samopozajmica bez potvrde da je član fizički prisutan
      // u biblioteci nije dozvoljena.
      if (parsed.data.presenceConfirmed !== true) {
        return Response.json(
          { error: "Za samopozajmicu moraš potvrditi da si fizički prisutan u biblioteci." },
          { status: 400 },
        );
      }
    }

    const xf = clientIp(req);
    const result = await issueLoan(parsed.data.memberNumber, parsed.data.barcode, user, hashIp(xf), {
      selfCheckout,
    });
    return Response.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof LoanError) return Response.json({ error: error.message }, { status: error.status });
    return apiError(error);
  }
}

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  active: z.enum(["true", "false"]).optional(),
  overdue: z.enum(["true", "false"]).optional(),
  userId: z.string().uuid().optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const url = new URL(req.url);
    const q = listSchema.safeParse(Object.fromEntries(url.searchParams));
    if (!q.success) return Response.json({ error: "Neispravni filteri." }, { status: 400 });

    const conditions = [];
    if (!can(user.role, "loan:read:all")) {
      // IDOR zaštita: učenik/nastavnik vidi SAMO svoje pozajmice.
      conditions.push(eq(loans.userId, user.id));
    } else if (q.data.userId) {
      conditions.push(eq(loans.userId, q.data.userId));
    }
    if (q.data.active === "true") conditions.push(isNull(loans.returnedAt));
    if (q.data.active === "false") conditions.push(sql`${loans.returnedAt} is not null`);
    if (q.data.overdue === "true") {
      conditions.push(isNull(loans.returnedAt));
      conditions.push(sql`${loans.dueAt} < now()`);
    }
    const where = conditions.length ? and(...conditions) : undefined;

    const [{ value: total }] = await db.select({ value: count() }).from(loans).where(where);
    const rows = await db
      .select({
        loan: loans,
        copy: bookCopies,
        book: books,
        borrower: { id: users.id, firstName: users.firstName, lastName: users.lastName, grade: users.grade, department: users.department },
      })
      .from(loans)
      .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
      .innerJoin(books, eq(bookCopies.bookId, books.id))
      .innerJoin(users, eq(loans.userId, users.id))
      .where(where)
      .orderBy(desc(loans.loanedAt))
      .limit(q.data.limit)
      .offset((q.data.page - 1) * q.data.limit);

    // Nastavnici vide samo status kašnjenja – bez naslova/istorije (ZZPL).
    const items =
      user.role === "teacher"
        ? rows.map((r) => ({
            id: r.loan.id,
            dueAt: r.loan.dueAt,
            returnedAt: r.loan.returnedAt,
            overdue: !r.loan.returnedAt && r.loan.dueAt < new Date(),
          }))
        : rows;

    return Response.json({ items, total, page: q.data.page, pages: Math.ceil(total / q.data.limit) });
  } catch (error) {
    return apiError(error);
  }
}
