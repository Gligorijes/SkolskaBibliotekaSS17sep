/**
 * Rate limiting.
 * - kritične rute (prijava, reset): DB evidencija u login_attempts – radi i više instanci
 * - ostale API rute: in-memory dopuna (ključevi su po korisniku/tokenu, ne po XFF-u)
 */
import { and, asc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

interface Bucket {
  count: number;
  resetAt: number;
  lastAccess: number; // for LRU eviction
}
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

/** Semafor za ograničavanje istovremenih argon2 operacija (issue #27). */
const ARGON2_MAX_CONCURRENT = 4;
const ARGON2_MAX_WAIT_MS = 30_000; // 30s max wait
let argon2Running = 0;
const argon2Waiters: Array<{ resolve: () => void; timeout: NodeJS.Timeout }> = [];

export async function withArgon2Semaphore<T>(fn: () => Promise<T>): Promise<T> {
  if (argon2Running >= ARGON2_MAX_CONCURRENT) {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        const idx = argon2Waiters.findIndex(w => w.resolve === resolve);
        if (idx >= 0) argon2Waiters.splice(idx, 1);
        reject(new Error("Argon2 semaphore timeout"));
      }, ARGON2_MAX_WAIT_MS);
      argon2Waiters.push({ resolve, timeout });
    });
  }
  argon2Running++;
  try {
    return await fn();
  } finally {
    argon2Running--;
    if (argon2Waiters.length > 0) {
      const next = argon2Waiters.shift()!;
      clearTimeout(next.timeout);
      next.resolve();
    }
  }
}

export interface RateLimitResult {
  ok: boolean;
  retryAfter: number;
}

function pruneBuckets(now: number) {
  if (buckets.size <= MAX_BUCKETS) return;

  // 1. Obriši istekle
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  if (buckets.size <= MAX_BUCKETS) return;

  // 2. LRU eviction - obriši najmanje korišćene
  const entries = Array.from(buckets.entries()).sort((a, b) => a[1].lastAccess - b[1].lastAccess);
  const toDelete = entries.slice(0, buckets.size - MAX_BUCKETS + 100);
  for (const [key] of toDelete) {
    buckets.delete(key);
  }
}

/**
 * Klasičan token-bucket u memoriji sa LRU eviction.
 * `consume=false` samo proverava limit bez brojanja — za ključeve (npr. email)
 * gde se smeju brojati SAMO neuspešni pokušaji (pravi brojač je u bazi).
 */
export function rateLimit(key: string, limit: number, windowMs: number, consume = true): RateLimitResult {
  const now = Date.now();
  pruneBuckets(now);
  const entry = buckets.get(key);
  if (!entry || entry.resetAt < now) {
    if (consume) buckets.set(key, { count: 1, resetAt: now + windowMs, lastAccess: now });
    return { ok: true, retryAfter: 0 };
  }
  entry.lastAccess = now;
  if (consume) {
    entry.count += 1;
    if (entry.count > limit) {
      return { ok: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
    }
    return { ok: true, retryAfter: 0 };
  }
  // Samo provera (bez brojanja): blokirano ako je već dostignut limit.
  if (entry.count >= limit) {
    return { ok: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { ok: true, retryAfter: 0 };
}

/**
 * DB consult + upis pokušaja. Koristi se tamo gde je bitno da
 * ograničenje važi i posle restarta i na više instanci.
 * Atomično: SELECT ... FOR UPDATE na ključu + INSERT u istoj transakciji.
 */
export async function dbRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  recordAttempt = true,
  success = false,
): Promise<RateLimitResult> {
  const fullKey = key.slice(0, 500);
  const since = new Date(Date.now() - windowMs);

  return db.transaction(async (tx) => {
    // Advisory lock po ključu (na nivou transakcije) — zatvara trku između
    // konkurentnih zahteva/instanci: SELECT FOR UPDATE zaključava samo redove
    // koji već postoje, pa bez ovoga dva istovremena INSERT-a mogu oba proći.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${fullKey}))`);

    const rows = await tx
      .select({ createdAt: loginAttempts.createdAt })
      .from(loginAttempts)
      .where(
        and(
          eq(loginAttempts.key, fullKey),
          eq(loginAttempts.success, false),
          gte(loginAttempts.createdAt, since),
        ),
      )
      .orderBy(asc(loginAttempts.createdAt))
      .limit(limit)
      .for("update");

    const value = rows.length;
    if (recordAttempt) {
      await tx.insert(loginAttempts).values({ key: fullKey, success });
    }
    if (value >= limit) {
      const oldest = rows[0]?.createdAt?.getTime() ?? Date.now();
      const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - Date.now()) / 1000));
      return { ok: false, retryAfter };
    }
    return { ok: true, retryAfter: 0 };
  });
}

/**
 * Atomično beleži neuspešne pokušaje prijave (više ključeva odjednom).
 * Uzima isti advisory lock kao dbRateLimit, pa čitanje limita i upis neuspeha
 * ne mogu da se "prelete" (trka između dva konkurentna zahteva).
 */
export async function recordFailedAttempts(keys: string[]): Promise<void> {
  if (!keys.length) return;
  const lockKey = keys[0].slice(0, 500);
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);
    await tx.insert(loginAttempts).values(
      keys.map((key) => ({ key: key.slice(0, 320), success: false })),
    );
  });
}

/** Brzi helper za API rute: vraća 429 odgovor ili null. */
export function rateLimitResponse(result: RateLimitResult) {
  if (result.ok) return null;
  return Response.json(
    { error: "Previše zahteva. Sačekaj malo pa pokušaj ponovo." },
    { status: 429, headers: { "Retry-After": String(result.retryAfter) } },
  );
}