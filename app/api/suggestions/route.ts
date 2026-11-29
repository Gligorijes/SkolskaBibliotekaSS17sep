/** GET/POST /api/suggestions – predlozi za nabavku knjiga. */
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { purchaseSuggestions } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { suggestionSchema } from "@/lib/validation";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/http";

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const limited = rateLimitResponse(rateLimit(`suggestions:${user.id}`, 10, 3_600_000));
    if (limited) return limited;
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const parsed = suggestionSchema.safeParse(body.data);
    if (!parsed.success) return Response.json({ error: "Proveri unete podatke." }, { status: 400 });
    const [row] = await db
      .insert(purchaseSuggestions)
      .values({ ...parsed.data, userId: user.id })
      .returning();
    return Response.json(row, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}

export async function GET() {
  try {
    const user = await requireAuth();
    const rows = await db
      .select()
      .from(purchaseSuggestions)
      .where(eq(purchaseSuggestions.userId, user.id))
      .orderBy(desc(purchaseSuggestions.createdAt))
      .limit(100);
    return Response.json({ items: rows, total: rows.length });
  } catch (error) {
    return apiError(error);
  }
}
