/**
 * GET /api/books/[id]/cover – lokalno sačuvana korica knjige (webp).
 * Javno (katalog je javan), uz lagani rate limit i dugotrajan cache —
 * klijenti ne idu na spoljne domene za korice.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { hashIp } from "@/lib/crypto";
import { clientIp, untrustedClientKey } from "@/lib/client-ip";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) {
    return Response.json({ error: "Nije pronađeno." }, { status: 404 });
  }

  const xf = clientIp(req);
  const fp = hashIp(xf) ?? untrustedClientKey(req, "cover", 60_000);
  const limited = rateLimitResponse(rateLimit(`cover:${fp}`, 120, 60_000));
  if (limited) return limited;

  try {
    const file = await readFile(join(process.cwd(), "data", "covers", `${id}.webp`));
    return new Response(new Uint8Array(file), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=86400, immutable",
      },
    });
  } catch {
    return Response.json({ error: "Korica nije lokalno sačuvana." }, { status: 404 });
  }
}
