process.env.TZ = "UTC";

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/db";
import { auditValue } from "@/lib/audit";
import {
  addSchoolCalendarDays,
  schoolCalendarMonth,
  schoolDaysBetween,
  startOfSchoolDay,
} from "@/lib/dates";
import { anonymizeExpiredUsers } from "@/services/jobs";
import { processEmailQueue } from "@/services/mail";
import { PATCH } from "@/app/api/admin/users/route";

const state = vi.hoisted(() => {
  const actor = {
    id: "11111111-1111-4111-8111-111111111111",
    role: "admin",
  };
  const subject = {
    id: "22222222-2222-4222-8222-222222222222",
    role: "student",
    accountStatus: "active",
    isActive: true,
  };
  const updates: { set: Record<string, unknown> }[] = [];
  const audits: Record<string, unknown>[] = [];
  const sentMails: unknown[] = [];
  const db = {
    select: () => ({
      from: () => ({ where: () => ({ limit: async () => [subject] }) }),
    }),
    transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        update: () => ({
          set: (set: Record<string, unknown>) => {
            updates.push({ set });
            return { where: () => ({ returning: async () => [{ id: subject.id }] }) };
          },
        }),
        insert: () => ({
          values: async (value: Record<string, unknown>) => {
            audits.push(value);
          },
        }),
      }),
  };
  return {
    actor,
    subject,
    updates,
    audits,
    sentMails,
    db,
    stepUp: true,
    sendMailShouldThrow: false,
    sendDelay: undefined as (() => Promise<void>) | undefined,
    env: {
      NODE_ENV: "test",
      SMTP_HOST: "smtp.test",
      SMTP_PORT: 587,
      SMTP_FROM: "biblioteka@example.rs",
      SMTP_USER: "",
      SMTP_PASS: "",
      APP_URL: "http://localhost:3000",
      TRUST_PROXY: false,
      LAN_DEMO: false,
      DATABASE_URL: "postgres://localhost:5432/test",
    },
  };
});

vi.mock("@/lib/env", () => ({ getEnv: () => state.env }));
vi.mock("@/lib/auth", () => ({ requireUserWithPermission: async () => state.actor }));
vi.mock("@/lib/step-up", () => ({ consumeStepUp: async () => state.stepUp }));
vi.mock("@/lib/client-ip", () => ({ clientIp: () => "127.0.0.1" }));
vi.mock("@/lib/crypto", () => ({ hashIp: () => "ip-hash" }));
vi.mock("@/db", () => ({ db: state.db }));
vi.mock("@/services/onboarding", () => ({
  createInvite: async () => ({ user: {}, token: "" }),
  OnboardingError: class OnboardingError extends Error {
    status = 400;
  },
}));
vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: async (mail: unknown) => {
        state.sentMails.push(mail);
        if (state.sendMailShouldThrow) throw new Error("SMTP nedostupan");
        if (state.sendDelay) await state.sendDelay();
      },
    }),
  },
}));

function belgradeParts(value: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Belgrade",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(value);
}

beforeEach(() => {
  state.stepUp = true;
  state.sendMailShouldThrow = false;
  state.sendDelay = undefined;
  state.subject.role = "student";
  state.subject.accountStatus = "active";
  state.subject.isActive = true;
  state.updates.length = 0;
  state.audits.length = 0;
  state.sentMails.length = 0;
});

describe("kalendarsko računanje u zoni Europe/Belgrade (TZ=UTC)", () => {
  it("prelazak na letnje vreme: jedan kalendarski dan traje 23 sata", () => {
    const start = startOfSchoolDay(new Date("2026-03-29T12:00:00.000Z"));
    const next = addSchoolCalendarDays(start, 1);
    expect(belgradeParts(start)).toBe("2026-03-29, 00:00");
    expect(belgradeParts(next)).toBe("2026-03-30, 00:00");
    expect(next.getTime() - start.getTime()).toBe(23 * 60 * 60_000);
  });

  it("prelazak na zimsko vreme: jedan kalendarski dan traje 25 sati", () => {
    const start = startOfSchoolDay(new Date("2026-10-24T22:00:00.000Z"));
    const next = addSchoolCalendarDays(start, 1);
    expect(belgradeParts(start)).toBe("2026-10-25, 00:00");
    expect(belgradeParts(next)).toBe("2026-10-26, 00:00");
    expect(next.getTime() - start.getTime()).toBe(25 * 60 * 60_000);
  });

  it("razlika dana i mesec se računaju po lokalnom kalendaru", () => {
    expect(schoolDaysBetween(
      new Date("2026-03-28T12:00:00.000Z"),
      new Date("2026-03-29T12:00:00.000Z"),
    )).toBe(1);
    // 31. maj 23:30 UTC već je 1. jun u Beogradu.
    expect(schoolCalendarMonth(new Date("2026-05-31T23:30:00.000Z"))).toBe(6);
  });
});

describe("redakcija ličnih imena u audit zapisu", () => {
  it("maskira ime/prezime i ime uz oznaku osobe", () => {
    const value = auditValue({
      firstName: "Ana",
      lastName: "Anić",
      napomena: "učenik Marko Petrović je podneo zahtev",
    }) as Record<string, unknown>;
    expect(value.firstName).toBe("[ime]");
    expect(value.lastName).toBe("[ime]");
    expect(value.napomena).toBe("učenik: [ime] je podneo zahtev");
  });

  it("ne dira ne-lične reči ni email adrese iz postojećih testova", () => {
    const value = auditValue({
      napomena: "učenik ucenik1@skola.edu.rs, SB17SEP:UC-0001",
    }) as Record<string, unknown>;
    expect(value.napomena).toBe("učenik [email], [članski broj]");
  });
});

describe("povlačenje naloga (/api/admin/users PATCH)", () => {
  const request = (body: unknown) => new Request("http://localhost/api/admin/users", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  const body = { action: "withdraw", userId: state.subject.id };

  it("zahteva step-up pre izmene", async () => {
    state.stepUp = false;
    const response = await PATCH(request(body));
    expect(response.status).toBe(403);
    expect((await response.json()).stepUpRequired).toBe(true);
    expect(state.updates).toHaveLength(0);
    expect(state.audits).toHaveLength(0);
  });

  it("postavlja withdrawn, isActive=false, vreme i audit zapis", async () => {
    const response = await PATCH(request(body));
    expect(response.status).toBe(200);
    expect(state.updates[0].set).toMatchObject({ accountStatus: "withdrawn", isActive: false });
    expect(state.updates[0].set.withdrawnAt).toBeInstanceOf(Date);
    expect(state.audits[0]).toMatchObject({
      action: "user.withdrawn",
      entityType: "user",
      entityId: state.subject.id,
      ipHash: "ip-hash",
    });
  });

  it("ne dozvoljava povlačenje osoblja", async () => {
    state.subject.role = "teacher";
    const response = await PATCH(request(body));
    expect(response.status).toBe(409);
    expect(state.updates).toHaveLength(0);
  });
});

describe("anonimizacija povučenih korisnika", () => {
  function fakeAnonymizeDb() {
    const calls: { kind: string; set?: Record<string, unknown> }[] = [];
    const candidate = {
      id: state.subject.id,
      email: "ucenik@skola.rs",
      accountStatus: "withdrawn",
      archivedAt: null,
      withdrawnAt: new Date("2025-01-01T00:00:00.000Z"),
    };
    const tx = {
      select: () => ({
        from: () => ({ where: () => ({ for: async () => [candidate] }) }),
      }),
      delete: () => ({
        where: async () => {
          calls.push({ kind: "delete" });
          return [];
        },
      }),
      update: () => ({
        set: (set: Record<string, unknown>) => {
          calls.push({ kind: "update", set });
          return {
            where: () => ({
              returning: async () =>
                set.accountStatus === "anonymized" ? [{ id: candidate.id }] : [],
            }),
          };
        },
      }),
    };
    return { calls, db: { transaction: async (fn: (t: unknown) => Promise<unknown>) => fn(tx) } as unknown as Database };
  }

  it("čisti zavisne podatke i broji stvarno anonimizovane redove", async () => {
    const { calls, db } = fakeAnonymizeDb();
    const result = await anonymizeExpiredUsers(30, new Date("2026-06-01T00:00:00.000Z"), db);
    expect(result.processed).toBe(1);
    expect(calls.filter((c) => c.kind === "delete")).toHaveLength(3);
    const queueRedaction = calls.find((c) => c.kind === "update" && c.set?.toEmail);
    expect(queueRedaction?.set?.toEmail).toBe(`anon-${state.subject.id.slice(0, 8)}@anon.local`);
    expect(queueRedaction?.set?.bodyHtml).not.toContain("Poštovani");
    const userUpdate = calls.find((c) => c.kind === "update" && c.set?.accountStatus === "anonymized");
    expect(userUpdate?.set).toMatchObject({ isActive: false, passwordHash: null });
  });
});

describe("email queue lease i dead-letter", () => {
  function fakeMailDb(row: Record<string, unknown>, options: { finalize?: boolean } = {}) {
    const calls: { set: Record<string, unknown> }[] = [];
    const db = {
      calls,
      transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          select: () => ({
            from: () => ({
              where: () => ({
                orderBy: () => ({ limit: () => ({ for: async () => [row] }) }),
              }),
            }),
          }),
          update: () => ({
            set: () => ({
              where: () => ({ returning: async () => [row] }),
            }),
          }),
        }),
      update: () => ({
        set: (set: Record<string, unknown>) => {
          calls.push({ set });
          return {
            where: () => ({
              returning: async () => {
                if (set.sentAt !== undefined) {
                  return options.finalize === false ? [] : [{ id: row.id }];
                }
                if (set.attempts !== undefined) return [{ attempts: set.attempts }];
                return [{ lockedAt: set.lockedAt }];
              },
            }),
          };
        },
      }),
    };
    return { calls, db: db as unknown as Database };
  }

  const row = (attempts: number) => ({
    id: "33333333-3333-4333-8333-333333333333",
    attempts,
    lockedAt: new Date("2026-01-01T00:00:00.000Z"),
    toEmail: "ucenik@skola.rs",
    subject: "Podsetnik",
    bodyHtml: "<p>Zdravo</p>",
  });

  it("produžava lease dok traje SMTP slanje i finalizuje uslovno", async () => {
    state.sendDelay = () => new Promise((resolve) => setTimeout(resolve, 40));
    const { calls, db } = fakeMailDb(row(0));
    const result = await processEmailQueue(1, db, 5);
    expect(result).toEqual({ sent: 1, deadLetters: 0 });
    expect(state.sentMails).toHaveLength(1);
    expect(calls.some((c) => c.set.lockedAt && c.set.sentAt === undefined && c.set.attempts === undefined)).toBe(true);
    expect(calls.some((c) => c.set.sentAt instanceof Date)).toBe(true);
  });

  it("posle petog neuspeha prijavljuje dead-letter umesto tihog zaglavljivanja", async () => {
    state.sendMailShouldThrow = true;
    const { calls, db } = fakeMailDb(row(4));
    const result = await processEmailQueue(1, db, 5);
    expect(result).toEqual({ sent: 0, deadLetters: 1 });
    const failure = calls.find((c) => c.set.attempts === 5);
    expect(String(failure?.set.error)).toContain("DEAD_LETTER:");
  });

  it("ne broji poruku koju je drugi worker već preuzeo", async () => {
    const { calls, db } = fakeMailDb(row(0), { finalize: false });
    const result = await processEmailQueue(1, db, 5);
    expect(result.sent).toBe(0);
    // Uspešno finalizovanje briše staru grešku (`error: null`), ali ne upisuje novu.
    expect(calls.some((c) => typeof c.set.error === "string" && c.set.error.length > 0)).toBe(false);
  });
});
