/**
 * Node.js deo instrumentacije (vidi instrumentation.ts).
 * Samo ovde smeju Node.js API pozivi (process.exit) — ovaj fajl se u edge
 * bundle-u uklanja kao mrtav kod.
 */
export async function registerNode() {
  // Tokom `next build` instrumentation se ne poziva (NEXT_PHASE), pa ova provera
  // važi samo za stvarni produkcioni start servera.
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  // Fail-fast u produkciji: bez obaveznih tajni aplikacija ne sme da startuje
  // (ranije je tiho radila sa localhost fallback bazom i bez JWT ključeva).
  if (process.env.NODE_ENV === "production") {
    const required = ["DATABASE_URL", "JWT_PRIVATE_KEY", "JWT_PUBLIC_KEY"];
    const missing = required.filter((key) => !process.env[key]);
    if (missing.length > 0) {
      console.error(`FATAL: nedostaju obavezne promenljive u produkciji: ${missing.join(", ")}`);
      process.exit(1);
    }
  }

  // Puna Zod validacija okruženja pri startu servera (ne tek na prvom zahtevu).
  const { getEnv } = await import("./lib/env");
  getEnv();

  // Eager dummy argon2 hash za izjednačavanje vremena prijave — ovde, a ne pri
  // učitavanju modula, da argon2 ne radi u svakom importu (build/testovi).
  const { primeDummyHash } = await import("./lib/password");
  primeDummyHash();
}
