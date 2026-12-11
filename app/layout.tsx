import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Analytics } from "@vercel/analytics/next";
import "./fonts/fonts.css";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { BottomNav } from "@/components/bottom-nav";
import { PwaRegister } from "@/components/pwa-register";
import { PwaInstall } from "@/components/pwa-install";
import { AppFrame } from "@/components/app-frame";
import { getCurrentUser } from "@/lib/auth";
import { display, resolveScript } from "@/lib/translit";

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
  themeColor: "#112d5e",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const script = resolveScript(store.get("sb_script")?.value);
  const theme = store.get("sb_theme")?.value === "dark" ? "dark" : "light";
  const comfort = store.get("sb_comfort")?.value === "1";
  const user = await getCurrentUser();

  return (
    <html
      lang={script === "cyrillic" ? "sr-Cyrl" : "sr-Latn"}
      className={theme === "dark" ? "dark" : undefined}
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
        <SiteHeader script={script} theme={theme} comfort={comfort} user={user ? { role: user.role, firstName: user.firstName } : null} />
        <AppFrame role={user?.role} script={script}>{children}</AppFrame>
        <SiteFooter script={script} role={user?.role} />
        <BottomNav script={script} loggedIn={!!user} />
        <PwaRegister />
        <PwaInstall script={script} />
        <Analytics />
      </body>
    </html>
  );
}
