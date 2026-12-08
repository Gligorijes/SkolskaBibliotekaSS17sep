/**
 * Rate limiting.
 * - kritične rute (prijava, reset): DB evidencija u login_attempts – radi i više instanci
 * - ostale API rute: in-memory dopuna (ključevi su po korisniku/tokenu, ne po XFF-u)
 */
import { and, asc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

interface Bucket {
  count: number;
  resetAt: number;
}
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

export interface RateLimitResult {
  ok: boolean;
  retryAfter: number;
}

function pruneBuckets(now: number) {
  if (buckets.size <= MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
    if (buckets.size <= MAX_BUCKETS) return;
  }
  // Hard cap: drop oldest entries rather than growing without bound.
  for (const key of buckets.keys()) {
    buckets.delete(key);
    if (buckets.size <= MAX_BUCKETS) return;
  }
}

/** Klasičan token-bucket u memoriji. */
export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  pruneBuckets(now);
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

/**
 * DB consult + upis neuspešnog pokušaja. Koristi se tamo gde je bitno da
 * ograničenje važi i posle restarta i na više instanci.
 */
export async function dbRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  recordAttempt = true,
): Promise<RateLimitResult> {
  const since = new Date(Date.now() - windowMs);
  const rows = await db
    .select({ createdAt: loginAttempts.createdAt })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.key, key.slice(0, 320)),
        eq(loginAttempts.success, false),
        gte(loginAttempts.createdAt, since),
      ),
    )
    .orderBy(asc(loginAttempts.createdAt))
    .limit(limit);
  const value = rows.length;
  if (recordAttempt) {
    await db.insert(loginAttempts).values({ key: key.slice(0, 320), success: false });
  }
  if (value >= limit) {
    const oldest = rows[0]?.createdAt?.getTime() ?? Date.now();
    const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - Date.now()) / 1000));
    return { ok: false, retryAfter };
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
