export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return;
  // Fail-fast validacija okruženja pri startu servera (ne tek na prvom zahtevu).
  const { getEnv } = await import("./lib/env");
  getEnv();
}
