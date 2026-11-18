import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

/**
 * ESLint 9 flat config.
 * `eslint-config-next` još uvek dolazi kao klasičan (eslintrc) config, pa ga
 * učitavamo preko `FlatCompat`-a. Pravila su ista kao `next lint` podrazumevano:
 * `core-web-vitals` + TypeScript pravila.
 */
const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

const config = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "test-results/**",
      "playwright-report/**",
      "next-env.d.ts",
      "drizzle/**",
    ],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];

export default config;
