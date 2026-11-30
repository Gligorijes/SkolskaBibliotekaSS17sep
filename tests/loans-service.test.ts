/* eslint-disable @typescript-eslint/no-explicit-any -- mockovi Drizzle upita namerno koriste dinamičke objekte */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  users: [] as any[],
  books: [] as any[],
  copies: [] as any[],
  loans: [] as any[],
  reservations: [] as any[],
  audit: [] as any[],
  settings: [] as any[],
}));

function tableRows(table: any): any[] {
  switch (table?.__table) {
    case "users": return state.users;
    case "books": return state.books;
    case "bookCopies": return state.copies;
    case "loans": return state.loans;
    case "reservations": return state.reservations;
    case "auditLogs": return state.audit;
    case "settings": return state.settings;
    default: return [];
  }
}

function project(row: any, selection: any): any {
  if (!selection) return { ...row };
  const out: any = {};
  for (const [key, value] of Object.entries(selection)) {
    const v = value as any;
    if (v && typeof v === "object" && "__table" in v) out[key] = { ...row };
    else out[key] = row[v?.name ?? key];
  }
  return out;
}

const pred = (fn: (row: any) => boolean) => ({ __pred: fn });

function matches(row: any, where: any): boolean {
  if (!where) return true;
  if (where.__pred) return where.__pred(row);
  return true;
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
          return Promise.resolve(resolve(q._rows.map((r: any) => project(r, selection))));
        } catch (e) {
          return Promise.reject(reject?.(e) ?? e);
        }
      },
    };
    return q;
  };
}

function makeUpdate() {
  return (table: any) => ({
    set(values: any) {
      return {
        where(w: any) {
          const updated: any[] = [];
          for (const row of tableRows(table)) {
            if (matches(row, w)) {
              Object.assign(row, values);
              updated.push({ ...row });
            }
          }
          const p: any = Promise.resolve(updated);
          p.returning = (selection?: any) =>
            Promise.resolve(updated.map((r) => project(r, selection)));
          return p;
        },
      };
    },
  });
}

function makeInsert() {
  return (table: any) => ({
    values(value: any) {
      const row = { id: `new-${tableRows(table).length + 1}`, ...value };
      tableRows(table).push(row);
      const p: any = Promise.resolve([row]);
      p.returning = (selection?: any) =>
        Promise.resolve([project(row, selection)]);
      return p;
    },
  });
}

vi.mock("@/db", () => {
  const tx = { select: makeSelect(), update: makeUpdate(), insert: makeInsert() };
  return {
    db: {
      transaction: async (fn: any) => fn(tx),
      select: makeSelect(),
      update: makeUpdate(),
      insert: makeInsert(),
    },
  };
});

vi.mock("@/db/schema", () => {
  const col = (name: string) => ({ name });
  return {
  users: {
    __table: "users", id: col("id"), memberNumber: col("memberNumber"),
    isActive: col("isActive"), accountStatus: col("accountStatus"), role: col("role"),
    firstName: col("firstName"), lastName: col("lastName"),
  },
  books: { __table: "books", id: col("id"), title: col("title") },
  bookCopies: {
    __table: "bookCopies", id: col("id"), bookId: col("bookId"), barcode: col("barcode"),
    status: col("status"), createdAt: col("createdAt"),
  },
  loans: {
    __table: "loans", id: col("id"), copyId: col("copyId"), userId: col("userId"),
    returnedAt: col("returnedAt"), dueAt: col("dueAt"),
  },
  reservations: {
    __table: "reservations", id: col("id"), bookId: col("bookId"), copyId: col("copyId"),
    userId: col("userId"), status: col("status"), expiresAt: col("expiresAt"),
  },
  auditLogs: { __table: "auditLogs" },
  settings: { __table: "settings", key: col("key"), value: col("value") },
  };
});

vi.mock("drizzle-orm", () => ({
  and: (...conds: any[]) => pred((r) => conds.filter(Boolean).every((c) => !c.__pred || c.__pred(r))),
  eq: (c: any, v: unknown) => pred((r) => r[c.name] === v),
  inArray: (c: any, vals: any[]) => pred((r) => vals.includes(r[c.name])),
  isNull: (c: any) => pred((r) => r[c.name] == null),
  sql: () => pred(() => true),
}));

vi.mock("@/services/mail", () => ({ sendReservationReady: vi.fn(async () => {}) }));

import { issueLoan, returnLoan } from "@/services/loans";

const student = () => ({
  id: "u1", memberNumber: "UC-0001", role: "student" as const,
  isActive: true, accountStatus: "active" as const, firstName: "Ana", lastName: "Anić",
});
const librarian = () => ({
  id: "lib", memberNumber: "LIB-0001", role: "librarian" as const,
  isActive: true, accountStatus: "active" as const, firstName: "Marko", lastName: "Marković",
});

function seedAvailableCopy() {
  state.books.push({ id: "b1", title: "Test knjiga" });
  state.copies.push({
    id: "c1", bookId: "b1", barcode: "BAR001", status: "available",
    createdAt: new Date("2026-01-01T00:00:00Z"),
  });
}

describe("servis pozajmica – bezbednosni tok", () => {
  beforeEach(() => {
    state.users.length = 0;
    state.books.length = 0;
    state.copies.length = 0;
    state.loans.length = 0;
    state.reservations.length = 0;
    state.audit.length = 0;
    state.settings.length = 0;
  });

  it("samopozajmicom odbija tuđu člansku karticu pre upita u bazu", async () => {
    await expect(issueLoan("UC-0002", "BAR001", student() as any, null, { selfCheckout: true }))
      .rejects.toMatchObject({ status: 403 });
    expect(state.loans).toHaveLength(0);
  });

  it("samopozajmica upisuje loanedBy=null i poseban audit zapis", async () => {
    const u = student();
    state.users.push(u);
    seedAvailableCopy();

    const result = await issueLoan("SB17SEP:UC-0001", "BAR001", u as any, null, {
      selfCheckout: true,
    });

    expect(result.loan.loanedBy).toBeNull();
    expect(state.copies[0].status).toBe("loaned");
    expect(state.audit[0]).toMatchObject({
      action: "loan.self_checkout", actorId: u.id, entityType: "loan",
    });
  });

  it("osoblje može da izda tuđoj kartici i ostaje navedeno kao izdavalac", async () => {
    const u = student();
    state.users.push(u, librarian());
    seedAvailableCopy();

    const result = await issueLoan("UC-0001", "BAR001", librarian() as any);

    expect(result.loan.loanedBy).toBe("lib");
    expect(state.audit[0].action).toBe("loan.created");
  });

  it("istekla ready rezervacija se zatvara i oslobađa primerak za novu pozajmicu", async () => {
    const u = student();
    state.users.push(u);
    seedAvailableCopy();
    state.copies[0].status = "reserved";
    state.reservations.push({
      id: "r1", userId: u.id, bookId: "b1", copyId: "c1", status: "ready",
      expiresAt: new Date("2026-01-01T00:00:00Z"),
    });

    const result = await issueLoan("UC-0001", "BAR001", u as any, null, {
      selfCheckout: true,
    });

    expect(result.loan.id).toBeTruthy();
    expect(state.reservations[0]).toMatchObject({ status: "expired" });
    expect(state.reservations[0].closedAt).toBeInstanceOf(Date);
    expect(state.copies[0].status).toBe("loaned");
  });

  it("vraćanje primerka u popravci ne prebacuje status u available", async () => {
    seedAvailableCopy();
    state.copies[0].status = "repair";
    state.loans.push({
      id: "l1", copyId: "c1", userId: "u1", returnedAt: null,
      dueAt: new Date("2030-01-01T00:00:00Z"),
    });

    const result = await returnLoan("BAR001", librarian() as any);

    expect(state.copies[0].status).toBe("repair");
    expect(result.loan.returnedAt).toBeInstanceOf(Date);
    expect(result).not.toHaveProperty("notice");
  });
});
