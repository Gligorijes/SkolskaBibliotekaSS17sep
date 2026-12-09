/* eslint-disable @typescript-eslint/no-explicit-any -- mockovi Drizzle upita namerno koriste dinamičke objekte */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  users: [] as Array<{ id: string; lastTotpStep: number | null }>,
  backupCodes: [] as Array<{ id: string; userId: string; codeHash: string; usedAt: Date | null }>,
}));

vi.mock("@/db", () => {
  function applyWhere(row: Record<string, unknown>, where: unknown): boolean {
    if (!where) return true;
    if (typeof where === "function") return Boolean(where(row));
    // drizzle expressions are opaque; our tests pass simple filter functions via mock helpers below.
    if (typeof where === "object" && where && "__pred" in (where as object)) {
      return (where as { __pred: (r: Record<string, unknown>) => boolean }).__pred(row);
    }
    return true;
  }

  const db = {
    update(table: unknown) {
      return {
        set(values: Record<string, unknown>) {
          return {
            where(where: unknown) {
              const isUsers = table === (globalThis as any).__usersTable;
              const rows = isUsers ? state.users : state.backupCodes;
              const updated: any[] = [];
              for (const row of rows) {
                if (!applyWhere(row as any, where)) continue;
                Object.assign(row, values);
                updated.push({ ...row });
              }
              return {
                returning() {
                  return Promise.resolve(updated);
                },
              };
            },
          };
        },
      };
    },
    select(selection: Record<string, unknown>) {
      return {
        from(table: unknown) {
          return {
            where(where: unknown) {
              const isUsers = table === (globalThis as any).__usersTable;
              const rows = (isUsers ? state.users : state.backupCodes).filter((r) => applyWhere(r as any, where));
              const mapped = rows.map((r) => {
                const out: Record<string, unknown> = {};
                for (const [k, v] of Object.entries(selection)) {
                  if (typeof v === "object" && v && "name" in (v as any)) out[k] = (r as any)[(v as any).name];
                  else out[k] = (r as any)[k];
                }
                return out;
              });
              return Promise.resolve(mapped);
            },
          };
        },
      };
    },
  };
  return { db };
});

vi.mock("@/db/schema", () => {
  const users = { id: { name: "id" }, lastTotpStep: { name: "lastTotpStep" } };
  const twoFactorBackupCodes = {
    id: { name: "id" },
    userId: { name: "userId" },
    codeHash: { name: "codeHash" },
    usedAt: { name: "usedAt" },
  };
  (globalThis as any).__usersTable = users;
  (globalThis as any).__backupCodesTable = twoFactorBackupCodes;
  return { users, twoFactorBackupCodes };
});

vi.mock("drizzle-orm", () => {
  const pred = (fn: (r: Record<string, unknown>) => boolean) => ({ __pred: fn });
  return {
    and: (...conds: any[]) => pred((r) => conds.filter(Boolean).every((c) => (c?.__pred ? c.__pred(r) : true))),
    or: (...conds: any[]) => pred((r) => conds.some((c) => (c?.__pred ? c.__pred(r) : true))),
    eq: (col: any, val: unknown) => pred((r) => r[col.name] === val),
    isNull: (col: any) => pred((r) => r[col.name] == null),
    sql: (strings: TemplateStringsArray, ...vals: unknown[]) => {
      // Support only `${users.lastTotpStep} < ${step}` used by claimTotpStep.
      const text = strings.join("?");
      if (text.includes("<")) {
        const step = vals[vals.length - 1] as number;
        return pred((r) => {
          const current = r.lastTotpStep as number | null;
          return current != null && current < step;
        });
      }
      return pred(() => true);
    },
  };
});

vi.mock("@/lib/crypto", () => ({
  decryptField: (v: string) => (v === "enc" ? "GOODSECRET" : `dec:${v}`),
}));

vi.mock("@/lib/password", () => ({
  verifyPassword: vi.fn(async (hash: string, code: string) => ({ verified: hash === `hash:${code}`, needsRehash: false })),
}));

vi.mock("otplib", () => ({
  authenticator: {
    options: {},
    checkDelta: vi.fn((code: string, secret: string) => {
      if (secret !== "GOODSECRET") return null;
      if (code === "111111") return 0;
      if (code === "222222") return 0;
      if (code === "333333") return 1;
      return null;
    }),
    check: vi.fn((code: string, secret: string) =>
      secret === "GOODSECRET" && ["111111", "222222", "333333"].includes(code)),
  },
}));

import { claimTotpStep, verifyTwoFactor } from "@/lib/totp";
import { verifyPassword } from "@/lib/password";

describe("TOTP replay protection", () => {
  beforeEach(() => {
    state.users = [{ id: "u1", lastTotpStep: null }];
    state.backupCodes = [];
    vi.spyOn(Date, "now").mockReturnValue(1000 * 30_000);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("first claim succeeds", async () => {
    await expect(claimTotpStep("u1", "GOODSECRET", "111111", null)).resolves.toBe(true);
    expect(state.users[0].lastTotpStep).toBe(1000);
  });

  it("same step replay is rejected", async () => {
    await expect(claimTotpStep("u1", "GOODSECRET", "111111", null)).resolves.toBe(true);
    await expect(claimTotpStep("u1", "GOODSECRET", "222222", 1000)).resolves.toBe(false);
    expect(state.users[0].lastTotpStep).toBe(1000);
  });

  it("later step is accepted", async () => {
    await expect(claimTotpStep("u1", "GOODSECRET", "111111", null)).resolves.toBe(true);
    await expect(claimTotpStep("u1", "GOODSECRET", "333333", 1000)).resolves.toBe(true);
    expect(state.users[0].lastTotpStep).toBe(1001);
  });

  it("prijava i step-up ne troše TOTP korak", async () => {
    const user = {
      id: "u1",
      twoFactorEnabled: true,
      twoFactorSecret: "enc",
      lastTotpStep: 1000,
    } as any;
    await expect(verifyTwoFactor(user, "111111")).resolves.toBe(true);
    await expect(verifyTwoFactor(user, "111111")).resolves.toBe(true);
    expect(state.users[0].lastTotpStep).toBeNull();
  });

  it("backup code still works and is single-use", async () => {
    state.backupCodes = [
      { id: "b1", userId: "u1", codeHash: "hash:ABCD1234", usedAt: null },
    ];
    const user = {
      id: "u1",
      twoFactorEnabled: true,
      twoFactorSecret: "enc",
      lastTotpStep: null,
    } as any;
    await expect(verifyTwoFactor(user, "ABCD1234")).resolves.toBe(true);
    expect(state.backupCodes[0].usedAt).toBeInstanceOf(Date);
    // second use
    (verifyPassword as any).mockClear?.();
    await expect(verifyTwoFactor(user, "ABCD1234")).resolves.toBe(false);
  });
});
