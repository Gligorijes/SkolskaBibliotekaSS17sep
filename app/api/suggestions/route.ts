/** GET/POST /api/suggestions – predlozi za nabavku knjiga. */
import { desc, eq, count } from "drizzle-orm";
import { db } from "@/db";
import { purchaseSuggestions } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { suggestionSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const parsed = suggestionSchema.safeParse(await req.json());
    if (!parsed.success) return Response.json({ error: "Proveri unete podatke." }, { status: 400 });
    const [row] = await db
      .insert(purchaseSuggestions)
      .values({ ...parsed.data, userId: user.id })
      .returning();
    return Response.json(row, { status: 201 });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 401 });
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
    return Response.json({ error: (error as Error).message }, { status: 401 });
  }
}
