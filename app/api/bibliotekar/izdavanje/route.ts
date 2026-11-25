/**
 * GET /api/bibliotekar/izdavanje – pomoćne informacije za brzo izdavanje.
 *
 * ?clan=<članski broj>  → provera članske karte (ime,status,broj pozajmica)
 * ?bookId=<uuid>        → slobodni primerci izabrane knjige (za bibliotekara)
 *
 * Samo osoblje sa pravom čitanja korisnika sme da koristi rutu; učenici i
 * nastavnici nemaju uvid u tuđe podatke. Podaci su minimalni (bez emaila).
 */
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookCopies, loans, users } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { can } from "@/lib/rbac";
import { normalizeMemberCode } from "@/lib/member-code";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

const querySchema = z
  .object({
    clan: z.string().min(3).max(64).optional(),
    bookId: z.string().uuid().optional(),
  })
  .refine((v) => Boolean(v.clan) !== Boolean(v.bookId), {
    message: "Navesti clan ili bookId.",
  });

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    if (!can(user.role, "loan:create") || !can(user.role, "users:read:all")) {
      return Response.json({ error: "Nemaš ovlašćenje za brzo izdavanje." }, { status: 403 });
    }
    const limited = rateLimitResponse(rateLimit(`quickloan:${user.id}`, 120, 60_000));
    if (limited) return limited;

    const url = new URL(req.url);
    const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return Response.json({ error: "Neispravan upit." }, { status: 400 });

    if (parsed.data.clan) {
      const code = normalizeMemberCode(parsed.data.clan);
      const [member] = await db
        .select({
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          memberNumber: users.memberNumber,
          role: users.role,
          grade: users.grade,
          department: users.department,
          accountStatus: users.accountStatus,
          isActive: users.isActive,
        })
        .from(users)
        .where(sql`upper(${users.memberNumber}) = ${code}`)
        .limit(1);
      if (!member) {
        return Response.json({ error: "Članska kartica nije pronađena." }, { status: 404 });
      }
      const [{ value: activeLoans }] = await db
        .select({ value: count() })
        .from(loans)
        .where(and(eq(loans.userId, member.id), isNull(loans.returnedAt)));
      return Response.json({ member: { ...member, activeLoans } });
    }

    const copies = await db
      .select({ id: bookCopies.id, barcode: bookCopies.barcode, inventoryNumber: bookCopies.inventoryNumber })
      .from(bookCopies)
      .where(and(eq(bookCopies.bookId, parsed.data.bookId!), eq(bookCopies.status, "available")))
      .orderBy(asc(bookCopies.inventoryNumber))
      .limit(20);
    return Response.json({ copies });
  } catch (error) {
    return apiError(error);
  }
}
