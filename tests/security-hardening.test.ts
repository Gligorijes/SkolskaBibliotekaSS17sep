import { describe, expect, it } from "vitest";
import { auditValue } from "../lib/audit";
import { readJsonBody } from "../lib/http";
import { requestIsSecure } from "../lib/request-security";
import { addSchoolDays, TIME_ZONE } from "../lib/dates";

function localParts(value: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(value);
}

describe("audit redakcija pri upisu", () => {
  it("maskira lične podatke i tajne u slobodnom tekstu", () => {
    const value = auditValue({
      napomena: "učenik ucenik1@skola.edu.rs, SB17SEP:UC-0001, +381 64 1234 567, sk_abcdefghijklmnop",
      broj: 42,
      aktivan: true,
    });
    expect(value).toEqual({
      napomena: "učenik [email], [članski broj], [telefon], [tajna]",
      broj: 42,
      aktivan: true,
    });
  });

  it("ograničava veličinu, nizove i dubinu", () => {
    const value = auditValue({
      tekst: "x".repeat(700),
      niz: Array.from({ length: 60 }, (_, i) => i),
      duboko: { a: { b: { c: { d: { e: { f: "tajna" } } } } } },
    }) as Record<string, unknown>;
    expect((value.tekst as string).endsWith("[skraćeno]")).toBe(true);
    expect((value.niz as unknown[]).length).toBe(50);
    expect((value.duboko as Record<string, unknown>).a).toBeDefined();
  });
});

describe("određivanje HTTPS-a", () => {
  const req = (url: string, proto?: string) =>
    new Request(url, { headers: proto ? { "x-forwarded-proto": proto } : {} });

  it("APP_URL je autoritativan", () => {
    expect(requestIsSecure(req("http://localhost:3000"), { APP_URL: "https://biblioteka.example.rs", TRUST_PROXY: false })).toBe(true);
    expect(requestIsSecure(req("https://biblioteka.example.rs"), { APP_URL: "http://localhost:3000", TRUST_PROXY: true })).toBe(false);
  });

  it("povlači X-Forwarded-Proto samo uz TRUST_PROXY i koristi prvu vrednost", () => {
    const forwarded = req("http://app:3000", "https, http");
    expect(requestIsSecure(forwarded, { APP_URL: "", TRUST_PROXY: true })).toBe(true);
    expect(requestIsSecure(forwarded, { APP_URL: "", TRUST_PROXY: false })).toBe(false);
  });
});

describe("čitanje JSON tela", () => {
  it("čita manji zahtev i prazno telo", async () => {
    const ok = await readJsonBody(new Request("http://localhost/api", {
      method: "POST",
      body: JSON.stringify({ ok: true }),
    }));
    expect(ok.ok && ok.data).toEqual({ ok: true });
    const empty = await readJsonBody(new Request("http://localhost/api", { method: "POST" }));
    expect(empty.ok && empty.data).toEqual({});
  });

  it("odbija deklarisanu i stvarno preveliku veličinu", async () => {
    const declared = await readJsonBody(new Request("http://localhost/api", {
      method: "POST",
      body: "{}",
      headers: { "content-length": "70000" },
    }), 1024);
    expect(!declared.ok && declared.response.status).toBe(413);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("x".repeat(600)));
        controller.enqueue(new TextEncoder().encode("y".repeat(600)));
        controller.close();
      },
    });
    const actual = await readJsonBody(new Request("http://localhost/api", {
      method: "POST",
      body: stream,
      duplex: "half",
    } as RequestInit), 1024);
    expect(!actual.ok && actual.response.status).toBe(413);
  });

  it("odbija neispravan JSON", async () => {
    const result = await readJsonBody(new Request("http://localhost/api", {
      method: "POST",
      body: "{neispravno",
    }));
    expect(!result.ok && result.response.status).toBe(400);
  });
});

describe("DST-safe rokovi pozajmica", () => {
  it("čuva lokalno vreme 10:00 preko prelaska na letnje računanje", () => {
    const result = addSchoolDays(new Date("2026-03-28T09:00:00.000Z"), 1);
    expect(localParts(result)).toBe("2026-03-29, 10:00");
  });

  it("čuva lokalno vreme 10:00 preko prelaska na zimsko računanje", () => {
    const result = addSchoolDays(new Date("2026-10-24T08:00:00.000Z"), 1);
    expect(localParts(result)).toBe("2026-10-25, 10:00");
  });
});
