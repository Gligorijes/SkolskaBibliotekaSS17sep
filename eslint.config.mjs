import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * ESLint 9 flat config.
 * `eslint-config-next@16` je native flat config, a `next lint` je uklonjen.
 * Uključujemo `core-web-vitals` i TypeScript pravila.
 */
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["app/api/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.type='MemberExpression'][callee.property.name='json'][callee.object.name='req']",
          message: "Use readJsonBody(req) instead of req.json() in API routes (size-limited, safe parsing).",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "node_modules/**",
    "test-results/**",
    "playwright-report/**",
    "coverage/**",
    "blob-report/**",
    "next-env.d.ts",
    "drizzle/**",
  ]),
]);
