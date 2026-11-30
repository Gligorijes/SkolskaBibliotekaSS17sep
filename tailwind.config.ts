import type { Config } from "tailwindcss";

/**
 * Tema u bojama školskog logotipa (`public/skola-logo.png`):
 * - brand `#112d5e` – duboka mornarsko-plava sa logotipa (dugmad, linkovi, naslovi)
 * - accent `#00c0c0` – tirkiz sa logotipa (sekundarni akcenat, istaknuti detalji)
 * - cream `#fdf7eb` – topla krem podloga sa logotipa (pozadina aplikacije)
 * - navy `#18223a`…`#0e1626` – neutralne plavo-sive nijanse za tekst, ivice i tamne površine
 * - gold (`#fdba3a`) zadržan je samo za upozorenja i statusna obaveštenja
 *   (nedostupni primerci, 2FA kodovi, potvrde prelaska godine).
 */
const brand = {
  50: "#eef3fb",
  100: "#dbe6f7",
  200: "#b9cef0",
  300: "#8cace4",
  400: "#5b85d3",
  500: "#3763bb",
  600: "#244b9b",
  700: "#112d5e",
  800: "#0d2349",
  900: "#0a1b39",
  950: "#061127",
};

const accent = {
  50: "#e6fbfb",
  100: "#c4f6f6",
  200: "#8feeee",
  300: "#4fdfdf",
  400: "#00c0c0",
  500: "#00a3a3",
  600: "#008585",
  700: "#006b6b",
  800: "#005454",
  900: "#003f3f",
  950: "#002323",
};

const cream = {
  50: "#fffdf7",
  100: "#fdf7eb",
  200: "#f8eed8",
  300: "#efe0c1",
  400: "#e4cf9f",
};

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand,
        school: brand,
        accent,
        cream,
        navy: {
          50: "#f5f8fc",
          100: "#eaeff7",
          200: "#d7e0ee",
          300: "#b6c4da",
          400: "#7e90ad",
          500: "#5b6c88",
          600: "#475871",
          700: "#37465c",
          800: "#253148",
          900: "#18223a",
          950: "#0e1626",
        },
        gold: {
          50: "#fff9ec",
          100: "#fff0c9",
          200: "#ffe08f",
          300: "#fdba3a",
          400: "#f9ab2d",
          500: "#f59e0b",
          600: "#d97706",
          700: "#b45309",
          800: "#92400e",
          900: "#78350f",
        },
        ink: "#18223a",
      },
      fontFamily: {
        sans: ["var(--font-dm-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-arimo)", "var(--font-dm-sans)", "system-ui", "sans-serif"],
        serif: ["var(--font-lora)", "Georgia", "serif"],
      },
      borderRadius: {
        "4xl": "2rem",
      },
      boxShadow: {
        card: "0 1px 2px rgba(17,45,94,0.05), 0 8px 24px -20px rgba(17,45,94,0.30)",
        soft: "0 1px 2px rgba(17,45,94,0.05), 0 12px 28px -22px rgba(17,45,94,0.34)",
        lift: "0 18px 36px -24px rgba(17,45,94,0.40)",
      },
      minHeight: {
        touch: "44px",
      },
    },
  },
  plugins: [],
};

export default config;
