import { afterEach, describe, expect, it, vi } from "vitest";

const osnovno: Record<string, string> = {
  NODE_ENV: "test",
  DATABASE_URL: "postgres://localhost:5432/test",
  JWT_PRIVATE_KEY: "test-private",
  JWT_PUBLIC_KEY: "test-public",
  FIELD_ENCRYPTION_KEY: "f".repeat(32),
  IP_HASH_SECRET: "i".repeat(16),
  APP_URL: "http://192.168.0.24:3000",
};

async function envSa(prepis: Record<string, string | undefined> = {}) {
  vi.resetModules();
  vi.unstubAllEnvs();
  for (const [key, value] of Object.entries({ ...osnovno, ...prepis })) {
    vi.stubEnv(key, value);
  }
  const { getEnv } = await import("@/lib/env");
  return getEnv();
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("validacija okruženja", () => {
  it.each(["1", "true"])("LAN_DEMO=%s uključuje lokalni HTTP režim", async (vrednost) => {
    expect((await envSa({ LAN_DEMO: vrednost })).LAN_DEMO).toBe(true);
  });

  it.each(["0", "false", undefined])("LAN_DEMO=%s ostaje isključen", async (vrednost) => {
    expect((await envSa({ LAN_DEMO: vrednost })).LAN_DEMO).toBe(false);
  });

  it("odbija LAN_DEMO na HTTPS domenu", async () => {
    await expect(envSa({ LAN_DEMO: "1", APP_URL: "https://biblioteka.example.rs" })).rejects.toThrow(/LAN_DEMO/);
  });

  it("TRUST_PROXY i DB_SSL prihvataju obe notacije", async () => {
    const ukljuceno = await envSa({ TRUST_PROXY: "1", DB_SSL: "true" });
    expect(ukljuceno.TRUST_PROXY).toBe(true);
    expect(ukljuceno.DB_SSL).toBe(true);

    const iskljuceno = await envSa({ TRUST_PROXY: "0", DB_SSL: "false" });
    expect(iskljuceno.TRUST_PROXY).toBe(false);
    expect(iskljuceno.DB_SSL).toBe(false);
  });
});
