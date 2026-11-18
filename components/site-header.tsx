import Image from "next/image";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n";
import type { Script } from "@/lib/translit";
import { Preferences } from "./preferences";
import { DesktopNav } from "./desktop-nav";

export async function SiteHeader({
  script,
  theme,
}: {
  script: Script;
  theme: "light" | "dark";
}) {
  const user = await getCurrentUser();

  return (
    <header className="header-elevate sticky top-0 z-40 border-b border-navy-100/70 bg-white/80 backdrop-blur-xl dark:border-navy-800 dark:bg-navy-950/80">
      {/* Tanka brend linija na vrhu */}
      <div
        aria-hidden
        className="h-1 w-full bg-gradient-to-r from-brand-500 via-gold-300 to-navy-900 dark:to-navy-700"
      />
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none"
          aria-label={t("library", script)}
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white ring-1 ring-navy-100 transition duration-500 group-hover:-rotate-3 group-hover:ring-brand-300 dark:bg-navy-900 dark:ring-navy-700">
            <Image
              src="https://tehnika.edu.rs/wp-content/uploads/2025/11/cropped-cropped-cropped-WhatsApp-Image-2025-10-05-at-03.52.01_d862de99-1-1.png"
              alt="Logo škole"
              width={40}
              height={40}
              className="h-9 w-9 rounded-lg object-contain transition duration-500 group-hover:scale-110"
            />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-display text-sm font-bold leading-tight text-navy-900 dark:text-navy-50">
              {t("schoolName", script)}
            </span>
            <span className="mt-0.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-300">
              {t("library", script)}
            </span>
          </span>
        </Link>

        <DesktopNav script={script} />

        <div className="ml-auto flex items-center gap-1.5 md:ml-2">
          <Preferences script={script} theme={theme} />
          {user ? (
            <Link
              href="/profil"
              className="hidden min-h-touch items-center gap-2 rounded-xl border border-navy-100 bg-white px-3 py-2 text-sm font-semibold text-navy-800 transition hover:border-brand-200 hover:text-brand-700 md:inline-flex dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100"
            >
              <span
                aria-hidden
                className="grid h-6 w-6 place-items-center rounded-full bg-brand-500 text-[11px] font-bold text-white"
              >
                {user.firstName.slice(0, 1).toUpperCase()}
              </span>
              {user.firstName}
            </Link>
          ) : (
            <Link href="/prijava" className="btn btn-primary px-3.5 text-sm">
              {t("login", script)}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
