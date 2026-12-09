import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  getEnv: () => ({
    FIELD_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
    IP_HASH_SECRET: "test-secret",
  }),
}));

import { dummyHash, verifyPassword, hashPassword } from "@/lib/password";

describe("dummyHash / timing-safe login helpers", () => {
  it("dummyHash vraća važeći argon2 hash", async () => {
    const h = await dummyHash();
    expect(typeof h).toBe("string");
    expect(h.startsWith("$argon2")).toBe(true);
  });

  it("dummyHash je determinističko (keširano)", async () => {
    const h = await dummyHash();
    // isti promise (keširan)
    const h2 = await dummyHash();
    expect(h2).toBe(h);
  });

  it("verifyPassword odbija pogrešnu lozinku protiv dummy hash-a", async () => {
    const h = await dummyHash();
    const { verified } = await verifyPassword(h, "pogresna-lozinka-123");
    expect(verified).toBe(false);
  });

  it("verifyPassword prihvata tačnu lozinku", async () => {
    const h = await hashPassword("TACNAlozinka123");
    const { verified } = await verifyPassword(h, "TACNAlozinka123");
    expect(verified).toBe(true);
  });

  it("verifyPassword odbija netačnu lozinku", async () => {
    const h = await hashPassword("TACNAlozinka123");
    const { verified } = await verifyPassword(h, "pogresna-lozinka-123");
    expect(verified).toBe(false);
  });
});