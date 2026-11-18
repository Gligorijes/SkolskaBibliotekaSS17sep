/**
 * Rate limiting.
 * - prijava/reset: DB evidencija (vidi login_attempts) – radi i više instanci
 * - ostale API rute: in-memory (za više instanci zameniti Redis/Upstash)
 */
interface Bucket {
  count: number;
  resetAt: number;
}
const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  ok: boolean;
  retryAfter: number;
}

/** Klasičan token-bucket u memoriji. */
export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }
  entry.count += 1;
  if (entry.count > limit) {
    return { ok: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { ok: true, retryAfter: 0 };
}

/** Brzi helper za API rute: vraća 429 odgovor ili null. */
export function rateLimitResponse(result: RateLimitResult) {
  if (result.ok) return null;
  return Response.json(
    { error: "Previše zahteva. Sačekaj malo pa pokušaj ponovo." },
    { status: 429, headers: { "Retry-After": String(result.retryAfter) } },
  );
}
