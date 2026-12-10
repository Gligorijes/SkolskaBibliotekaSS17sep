import type { Config } from "tailwindcss";

/**
 * Tema u bojama školskog logotipa (`public/skola-logo.png`):
 * - brand `#112d5e` – duboka mornarsko-plava sa logotipa (dugmad, linkovi, naslovi)
 * - accent `#00c0c0` – tirkiz sa logotipa (sekundarni akcenat, istaknuti detalji)
 * - cream `#fdf7eb` – topla krem podloga sa logotipa (pozadina aplikacije)
 * - navy `#18223a`…`#0e1626` – neutralne plavo-sive nijanse za tekst, ivice i tamne površine
 * - gold (`#fdba3a`) zadržan je samo za upozorenja i statusna obaveštenja.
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

const navy = {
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
        primary: brand,
        accent,
        cream,
        navy,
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
        glow: "0 10px 30px -12px rgba(0,192,192,0.38)",
        "brand-glow": "0 12px 32px -12px rgba(17,45,94,0.42)",
      },
      minHeight: {
        touch: "44px",
      },
      transitionDuration: {
        120: "120ms",
        180: "180ms",
        250: "250ms",
        350: "350ms",
      },
      transitionTimingFunction: {
        "out-soft": "cubic-bezier(0.22, 1, 0.36, 1)",
        spring: "cubic-bezier(0.34, 1.45, 0.64, 1)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(10px) scale(0.99)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        pop: {
          "0%": { opacity: "0", transform: "translateY(-4px) scale(0.98)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        floaty: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-7px)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-500px 0" },
          "100%": { backgroundPosition: "500px 0" },
        },
        "pulse-dot": {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.55", transform: "scale(0.82)" },
        },
        "skeleton-pulse": {
          "0%, 100%": { opacity: "0.55" },
          "50%": { opacity: "1" },
        },
        "menu-in": {
          from: { opacity: "0", transform: "translateY(-2px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-up": "fade-up 320ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 220ms ease-out both",
        pop: "pop 150ms cubic-bezier(0.22, 1, 0.36, 1) both",
        floaty: "floaty 5s ease-in-out infinite",
        shimmer: "shimmer 1.8s linear infinite",
        "pulse-dot": "pulse-dot 1.8s ease-in-out infinite",
        skeleton: "skeleton-pulse 1.8s ease-in-out infinite",
        "menu-in": "menu-in 140ms ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
