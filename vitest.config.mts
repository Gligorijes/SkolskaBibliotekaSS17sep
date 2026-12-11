import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: { "@": root.replace(/[\\/]$/, "") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globals: true,
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "lcov"],
      reportsDirectory: "coverage",
      thresholds: {
        // Globalni pragovi se ne smanjuju.
        statements: 50,
        branches: 35,
        functions: 45,
        lines: 50,
        // Dodatni pragovi po datotekama koje su zaista uključene u coverage.
        // auth/session i API rute trenutno nisu pokrivene unit testovima —
        // za njih su potrebni namenski testovi (vidi docs/izvestaj-bezbednosnog-pregleda.md).
        "**/lib/env.ts": { lines: 62, branches: 36, functions: 87 },
        "**/lib/request-security.ts": { lines: 80, branches: 80, functions: 90 },
        "**/lib/audit.ts": { lines: 80, branches: 75, functions: 70 },
        "**/lib/login-schema.ts": { lines: 90 },
        "**/lib/profile-change-schema.ts": { lines: 90 },
        "**/lib/validation.ts": { lines: 85 },
        "**/lib/sanitize.ts": { lines: 55, branches: 40, functions: 60 },
        "**/lib/password.ts": { lines: 15 },
      },
    },
  },
});
