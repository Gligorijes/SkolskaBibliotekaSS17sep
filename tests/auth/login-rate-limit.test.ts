/* eslint-disable @typescript-eslint/no-explicit-any -- mockovi Drizzle upita namerno koriste dinamičke objekte */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  getEnv: () => ({
    IP_HASH_SECRET: "test-ip-hash-secret-123456",
    APP_URL: "http://localhost:3000",
    TRUST_PROXY: false,
    REFRESH_TOKEN_TTL_DAYS: 30,
    ABSOLUTE_SESSION_DAYS: 30,
    CRON_SECRET: "",
  }),
}));

vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

// Lozinke uvek "pogrešne" da se ne zavisi od argon2 u testu; ostatak modula
// (npr. passwordSchema koji koristi lib/validation) ostaje stvarni.
vi.mock("@/lib/password", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/password")>();
  return {
    ...actual,
    verifyPassword: vi.fn(async () => ({ verified: false, needsRehash: false })),
    dummyHash: vi.fn(async () => "$argon2id$v=19$m=65536,t=3,p=1$dummy$dummy"),
    hashPassword: vi.fn(async () => "$argon2id$hash"),
  };
});

vi.mock("@/lib/cookies", () => ({
  setAuthCookies: vi.fn(async () => {}),
  clearAuthCookies: vi.fn(async () => {}),
  getAccessToken: vi.fn(async () => undefined),
  getRefreshToken: vi.fn(async () => undefined),
}));

vi.mock("@/lib/session", () => ({ createSession: vi.fn() }));

vi.mock("@/services/mail", () => ({
  hasRecentEmail: vi.fn(async () => true),
  sendSecurityAlert: vi.fn(async () => {}),
}));

vi.mock("@/db", () => {
  const insertChain: any = { values: vi.fn(async () => ({})) };
  const selectChain: any = () => {
    const q: any = {
      from: () => q,
      where: () => q,
      orderBy: () => q,
      limit: () => q,
      for: () => q,
      then: (res: any, rej: any) => Promise.resolve([]).then(res, rej),
    };
    return q;
  };
  const tx: any = {
    select: selectChain,
    insert: () => insertChain,
    execute: vi.fn(async () => ({})), // pg_advisory_xact_lock u dbRateLimit/recordFailedAttempts
    update: () => ({ set: () => ({ where: () => Promise.resolve([]) }) }),
  };
  const db: any = {
    select: selectChain,
    insert: () => insertChain,
    transaction: async (cb: any) => cb(tx),
  };
  return { db };
});

import { POST } from "@/app/api/auth/login/route";

function loginReq(email: string) {
  return new Request("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "vitest-agent/1.0",
      origin: "http://localhost:3000",
    },
    body: JSON.stringify({ email, password: "pogresna-lozinka-123" }),
  });
}

describe("POST /api/auth/login — rate limit PRE verifyPassword", () => {
  it("11 loših lozinki za isti email+ fingerprint → 429 na 11. pokušaju, sa Retry-After", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await POST(loginReq("ucenik@test.rs"));
      expect(res.status).toBe(401);
    }
    const res = await POST(loginReq("ucenik@test.rs"));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBeTruthy();
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBeTruthy();
  });

  it("pair bucket je po emailu — drugi email sa istog klijenta nije blokiran", async () => {
    const res = await POST(loginReq("drugi-ucenik@test.rs"));
    expect(res.status).toBe(401); // ne 429
  });
});
