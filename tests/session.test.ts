/* eslint-disable @typescript-eslint/no-explicit-any -- mockovi Drizzle upita namerno koriste dinamičke objekte */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  sessions: [] as any[],
  users: [] as any[],
  txLog: [] as string[],
}));

function matches(row: any, where: any): boolean {
  if (!where) return true;
  if (where?.__pred) return where.__pred(row);
  return true;
}

function tableRows(table: any): any[] {
  if (table?.isActive) return state.users;
  return state.sessions;
}

function makeSelect() {
  return (selection?: any) => {
    const q: any = {
      _rows: [] as any[],
      from(table: any) { q._rows = [...tableRows(table)]; return q; },
      where(w: any) { q._rows = q._rows.filter((r: any) => matches(r, w)); return q; },
      orderBy() { return q; },
      limit() { return q; },
      for() { return q; },
      then(resolve: any, reject: any) {
        try {
          const rows = q._rows.map((r: any) => {
            if (!selection) return { ...r };
            const out: any = {};
            for (const [k, v] of Object.entries(selection)) out[k] = r[(v as any)?.name ?? k];
            return out;
          });
          return Promise.resolve(resolve(rows));
        } catch (e) { return Promise.reject(reject?.(e) ?? e); }
      },
    };
    return q;
  };
}

function makeUpdate() {
  return () => ({
    set(values: any) {
      return {
        where(w: any) {
          const updated: any[] = [];
          for (const row of state.sessions) {
            if (matches(row, w)) { Object.assign(row, values); updated.push({ ...row }); }
          }
          const p: any = Promise.resolve(updated);
          p.returning = (sel?: any) => Promise.resolve(updated.map((r) => {
            if (!sel) return r;
            const out: any = {};
            for (const [k, v] of Object.entries(sel)) out[k] = r[(v as any)?.name ?? k];
            return out;
          }));
          return p;
        },
      };
    },
  });
}

function makeInsert() {
  return () => ({
    values(value: any) {
      const row = { id: `s${state.sessions.length + 1}`, revokedAt: null, usedAt: null, createdAt: new Date("2026-01-01T00:00:00Z"), ...value };
      state.sessions.push(row);
      const p: any = Promise.resolve([row]);
      p.returning = () => Promise.resolve([{ ...row }]);
      return p;
    },
  });
}

vi.mock("@/db", () => {
  const txApi = { select: makeSelect(), update: makeUpdate(), insert: makeInsert() } as any;
  return {
    db: {
      transaction: async (fn: any) => fn(txApi),
      select: makeSelect(),
      update: makeUpdate(),
      insert: makeInsert(),
    },
  };
});

vi.mock("@/db/schema", () => {
  const col = (name: string) => ({ name });
  return {
    sessions: {
      id: col("id"), userId: col("userId"), familyId: col("familyId"), tokenHash: col("tokenHash"),
      deviceLabel: col("deviceLabel"), ipHash: col("ipHash"), expiresAt: col("expiresAt"),
      usedAt: col("usedAt"), revokedAt: col("revokedAt"), createdAt: col("createdAt"),
    },
    users: { id: col("id"), isActive: col("isActive") },
  };
});

vi.mock("drizzle-orm", () => {
  const pred = (fn: (r: any) => boolean) => ({ __pred: fn });
  return {
    and: (...conds: any[]) => pred((r) => conds.filter(Boolean).every((c) => c?.__pred ? c.__pred(r) : true)),
    eq: (col: any, val: unknown) => pred((r) => r[col.name] === val),
    gt: (col: any, val: any) => pred((r) => r[col.name] > val),
    inArray: (col: any, vals: any[]) => pred((r) => vals.includes(r[col.name])),
    isNull: (col: any) => pred((r) => r[col.name] == null),
    asc: () => ({}),
  };
});

vi.mock("./env", () => ({ getEnv: () => ({ REFRESH_TOKEN_TTL_DAYS: 30 }) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ REFRESH_TOKEN_TTL_DAYS: 30 }) }));
vi.mock("@/lib/crypto", () => ({
  tokenHash: (v: string) => `h:${v}`,
  legacyTokenHash: (v: string) => `l:${v}`,
  randomToken: () => "new-refresh",
}));
vi.mock("@/lib/jwt", () => ({
  signAccessToken: vi.fn(async () => "access-token"),
}));

import { rotateSessionByToken, SessionReuseError } from "@/lib/session";

describe("session reuse detection", () => {
  beforeEach(() => {
    state.sessions = [];
    state.users = [{ id: "u1", isActive: true }];
  });

  it("revokes whole family before throwing on reused refresh token (posle grace period-a)", async () => {
    const now = Date.now();
    state.sessions = [
      // korišćen pre 60 s — više nije grace period (30 s) => krađa
      { id: "s1", userId: "u1", familyId: "f1", tokenHash: "h:old", usedAt: new Date(now - 60_000), revokedAt: null, expiresAt: new Date(now + 10_000), createdAt: new Date("2026-01-01T00:00:00Z"), deviceLabel: "d", ipHash: null },
      { id: "s2", userId: "u1", familyId: "f1", tokenHash: "h:current", usedAt: null, revokedAt: null, expiresAt: new Date(now + 10_000), createdAt: new Date("2026-01-02T00:00:00Z"), deviceLabel: "d", ipHash: null },
    ];
    await expect(rotateSessionByToken("old")).rejects.toBeInstanceOf(SessionReuseError);
    expect(state.sessions.every((s) => s.revokedAt instanceof Date)).toBe(true);
  });

  it("returns null within 30s grace (parallel tab) without revoking the family", async () => {
    const now = Date.now();
    state.sessions = [
      // korišćen pre 1 s — unutar grace period-a => paralelni tab, ne krađa
      { id: "s1", userId: "u1", familyId: "f1", tokenHash: "h:old", usedAt: new Date(now - 1000), revokedAt: null, expiresAt: new Date(now + 10_000), createdAt: new Date("2026-01-01T00:00:00Z"), deviceLabel: "d", ipHash: null },
      { id: "s2", userId: "u1", familyId: "f1", tokenHash: "h:current", usedAt: null, revokedAt: null, expiresAt: new Date(now + 10_000), createdAt: new Date("2026-01-02T00:00:00Z"), deviceLabel: "d", ipHash: null },
    ];
    const result = await rotateSessionByToken("old");
    expect(result).toBeNull();
    expect(state.sessions.every((s) => s.revokedAt == null)).toBe(true);
  });

  it("caps rotated session expiry at the 30-day family deadline", async () => {
    const day = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const familyStart = new Date(now - 20 * day);
    state.sessions = [
      { id: "s1", userId: "u1", familyId: "f2", tokenHash: "h:old", usedAt: null, revokedAt: null, expiresAt: new Date(now + 10 * day), createdAt: familyStart, deviceLabel: "d", ipHash: null },
    ];

    const rotated = await rotateSessionByToken("old");
    expect(rotated).not.toBeNull();
    const created = state.sessions.find((s) => s.id === rotated!.sessionId);
    expect(created?.expiresAt.getTime()).toBeLessThanOrEqual(familyStart.getTime() + 30 * day);
  });
});
