import Image from "next/image";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { t, type TranslationKey } from "@/lib/i18n";
import type { Script } from "@/lib/translit";
import { Preferences } from "./preferences";

const navItems: Array<{ href: string; key: TranslationKey }> = [
  { href: "/", key: "home" },
  { href: "/katalog", key: "catalog" },
  { href: "/moje-pozajmice", key: "myLoans" },
  { href: "/rezervacije", key: "reservations" },
  { href: "/o-biblioteci", key: "about" },
];

export async function SiteHeader({
  script,
  theme,
}: {
  script: Script;
  theme: "light" | "dark";
}) {
  const user = await getCurrentUser();

  return (
    <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur dark:bg-slate-950/95">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
        <Link href="/" className="flex min-w-0 items-center gap-2" aria-label={t("library", script)}>
          <Image
            src="https://tehnika.edu.rs/wp-content/uploads/2025/11/cropped-cropped-cropped-WhatsApp-Image-2025-10-05-at-03.52.01_d862de99-1-1.png"
            alt="Logo škole"
            width={40}
            height={40}
            className="h-10 w-10 shrink-0 rounded-lg object-contain"
          />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold leading-tight text-school-800 dark:text-school-300">
              {t("schoolName", script)}
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">{t("library", script)}</span>
          </span>
        </Link>

        <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label="Glavna navigacija">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="min-h-touch rounded-lg px-3 py-2 text-sm font-medium hover:bg-school-50 dark:hover:bg-slate-800"
            >
              {t(item.key, script)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1 md:ml-2">
          <Preferences script={script} theme={theme} />
          {user ? (
            <Link
              href="/profil"
              className="hidden min-h-touch items-center rounded-lg bg-school-700 px-3 py-2 text-sm text-white md:inline-flex"
            >
              {user.firstName}
            </Link>
          ) : (
            <Link
              href="/prijava"
              className="inline-flex min-h-touch items-center rounded-lg bg-school-700 px-3 py-2 text-sm text-white"
            >
              {t("login", script)}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
