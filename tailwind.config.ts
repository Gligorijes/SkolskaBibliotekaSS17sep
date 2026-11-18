import type { Config } from "tailwindcss";

/**
 * Tema usklađena sa sajtom škole (tehnika.edu.rs):
 * - coral `#f45d46` – primarni akcenat (dugmad, linkovi)
 * - navy `#272536` / `#18171e` – zaglavlja, footer, duboki tonovi
 * - gold `#fdba3a` – sekundarni akcenat
 * - svetlo-plava `#e5f5fd` – nema poseban token, koristi se `sky-50`
 *
 * `school` je zadržan kao alias za `brand` da postojeće klase ostanu
 * kompatibilne, ali sada nose brend boju škole.
 */
const brand = {
  50: "#fff4f1",
  100: "#ffe6e0",
  200: "#ffc9bd",
  300: "#ffa48f",
  400: "#fb7a5f",
  500: "#f45d46",
  600: "#e0452c",
  700: "#bc3622",
  800: "#9a2f1f",
  900: "#7d2b1e",
  950: "#451510",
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
        navy: {
          50: "#f6f6f9",
          100: "#ecebf1",
          200: "#d6d4df",
          300: "#b4b1c5",
          400: "#8b87a3",
          500: "#6b6784",
          600: "#555168",
          700: "#454156",
          800: "#302d40",
          900: "#272536",
          950: "#18171e",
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
        ink: "#312e43",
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
        soft: "0 1px 2px rgba(24,23,30,0.04), 0 10px 30px -18px rgba(24,23,30,0.28)",
        lift: "0 24px 48px -24px rgba(24,23,30,0.38)",
        glow: "0 14px 34px -16px rgba(244,93,70,0.55)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "scale-in": {
          "0%": { opacity: "0", transform: "scale(0.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        float: {
          "0%, 100%": { transform: "translate3d(0, 0, 0) scale(1)" },
          "50%": { transform: "translate3d(0, -10px, 0) scale(1.03)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "200% 50%" },
          "100%": { backgroundPosition: "-200% 50%" },
        },
        pop: {
          "0%": { opacity: "0", transform: "scale(0.7)" },
          "60%": { transform: "scale(1.08)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "slide-in-right": {
          "0%": { opacity: "0", transform: "translateX(14px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        "pulse-ring": {
          "0%": { transform: "scale(0.9)", opacity: "0.7" },
          "70%": { transform: "scale(1.6)", opacity: "0" },
          "100%": { transform: "scale(1.6)", opacity: "0" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.55s cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 0.4s ease-out both",
        "scale-in": "scale-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) both",
        float: "float 8s ease-in-out infinite",
        "float-slow": "float 12s ease-in-out infinite",
        shimmer: "shimmer 6s linear infinite",
        pop: "pop 0.4s cubic-bezier(0.22, 1, 0.36, 1) both",
        "slide-in-right": "slide-in-right 0.5s cubic-bezier(0.22, 1, 0.36, 1) both",
        "pulse-ring": "pulse-ring 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite",
      },
      transitionTimingFunction: {
        spring: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      minHeight: {
        touch: "44px",
      },
    },
  },
  plugins: [],
};

export default config;
