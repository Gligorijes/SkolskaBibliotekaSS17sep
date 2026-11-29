import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Arimo, DM_Sans, Lora } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { BottomNav } from "@/components/bottom-nav";
import { PwaRegister } from "@/components/pwa-register";
import { PwaInstall } from "@/components/pwa-install";
import { PageTransition } from "@/components/page-transition";
import { getCurrentUser } from "@/lib/auth";
import { display } from "@/lib/translit";

/**
 * Fontovi se preuzimaju pri buildu i serviraju sa istog domena
 * (`font-src 'self' data:` u CSP-u ostaje nepromenjen).
 */
const dmSans = DM_Sans({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-dm-sans",
});

const arimo = Arimo({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-arimo",
});

const lora = Lora({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-lora",
});

export const metadata: Metadata = {
  title: {
    default: "Školska biblioteka – Srednja škola 17. septembar, Lajkovac",
    template: "%s | Školska biblioteka",
  },
  description: "Katalog, pozajmice i lektira školske biblioteke Srednje škole 17. septembar u Lajkovcu.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Biblioteka", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
  robots: { index: false, follow: false }, // interni sistem škole
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f45d46",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const theme = store.get("sb_theme")?.value === "dark" ? "dark" : "light";
  const comfort = store.get("sb_comfort")?.value === "1";
  const user = await getCurrentUser();

  return (
    <html
      lang={script === "cyrillic" ? "sr-Cyrl" : "sr-Latn"}
      className={`${dmSans.variable} ${arimo.variable} ${lora.variable} ${theme === "dark" ? "dark" : ""}`}
      data-comfort={comfort ? "on" : "off"}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body className="min-h-screen pb-20 font-sans md:pb-0">
        <a
          href="#glavni-sadrzaj"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-xl focus:bg-brand-500 focus:px-3 focus:py-2 focus:text-white"
        >
          {display("Preskoči na sadržaj", script)}
        </a>
        <SiteHeader script={script} theme={theme} comfort={comfort} />
        <main id="glavni-sadrzaj" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
          <PageTransition>{children}</PageTransition>
        </main>
        <SiteFooter script={script} />
        <BottomNav script={script} role={user?.role} />
        <PwaRegister />
        <PwaInstall script={script} />
      </body>
    </html>
  );
}
