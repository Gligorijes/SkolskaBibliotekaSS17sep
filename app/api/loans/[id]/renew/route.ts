/** POST /api/loans/[id]/renew – produženje pozajmice. */
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { renewLoan, LoanError } from "@/services/loans";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const result = await renewLoan(id, user);
    return Response.json(result);
  } catch (error) {
    if (error instanceof LoanError) return Response.json({ error: error.message }, { status: error.status });
    return apiError(error);
  }
}
