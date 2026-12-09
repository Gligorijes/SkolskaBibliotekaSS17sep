import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { display, type Script } from "@/lib/translit";
import { Preferences } from "./preferences";
import { DesktopNav } from "./desktop-nav";

export async function SiteHeader({
  script,
  theme,
  comfort,
}: {
  script: Script;
  theme: "light" | "dark";
  comfort: boolean;
}) {
  const user = await getCurrentUser();

  return (
    <header className="sticky top-0 z-40 border-b border-navy-200/80 bg-cream-50/95 backdrop-blur dark:border-navy-800 dark:bg-navy-950/95">
      {/* Tanka linija u bojama logotipa: mornarsko-plava → tirkiz */}
      <div aria-hidden className="h-1 w-full bg-gradient-to-r from-brand-700 via-brand-600 to-accent-400" />
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none"
          aria-label={`${t("schoolName", script)} – ${t("library", script)}`}
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-cream-50 ring-1 ring-navy-100 transition group-hover:ring-brand-300 dark:bg-navy-900 dark:ring-navy-700">
            {/* eslint-disable-next-line @next/next/no-img-element -- CSP blokira inline stilove koje next/image ubacuje */}
            <img
              src="/skola-logo.png"
              alt=""
              width={40}
              height={40}
              aria-hidden
              className="h-9 w-9 rounded-lg object-contain"
            />
          </span>
          <span className="min-w-0">
            <span className="hidden truncate font-display text-sm font-bold leading-tight text-navy-900 sm:block dark:text-navy-50">
              {t("schoolName", script)}
            </span>
            <span className="block truncate font-display text-[13px] font-bold leading-tight text-navy-900 sm:hidden dark:text-navy-50">
              {t("library", script)}
            </span>
            <span className="mt-0.5 hidden truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-700 sm:block sm:text-[11px] sm:tracking-[0.14em] dark:text-brand-300">
              {t("library", script)}
            </span>
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {(user?.role === "librarian" || user?.role === "admin") && (
            <Link
              href="/bibliotekar"
              className="inline-flex min-h-touch items-center gap-2 rounded-lg bg-brand-700 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-800 dark:bg-brand-400 dark:text-navy-950 dark:hover:bg-brand-300"
            >
              <LayoutDashboard size={16} aria-hidden />
              <span className="hidden sm:inline">{display("Panel bibliotekara", script)}</span>
              <span className="sm:hidden">{display("Panel", script)}</span>
            </Link>
          )}
          <Preferences script={script} theme={theme} comfort={comfort} />
          {user ? (
            <Link
              href="/profil"
              className="inline-flex min-h-touch items-center gap-2 rounded-lg border border-navy-200 bg-white px-2.5 py-2 text-sm font-semibold text-navy-800 transition hover:border-brand-200 hover:text-brand-700 sm:px-3 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100"
              aria-label={display("Moj profil", script)}
            >
              <span
                aria-hidden
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white"
              >
                {user.firstName.slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden max-w-[10rem] truncate md:inline">{user.firstName}</span>
            </Link>
          ) : (
            <Link href="/prijava" className="btn btn-primary min-h-touch px-4 text-sm">
              {t("login", script)}
            </Link>
          )}
        </div>
      </div>

      {/* Navigacija u sopstvenom redu na desktopu — stavke ostaju u jednom redu bez prelamanja. */}
      <div className="hidden border-t border-navy-100/80 md:block dark:border-navy-800/80">
        <div className="mx-auto max-w-7xl px-2">
          <DesktopNav script={script} role={user?.role} />
        </div>
      </div>
    </header>
  );
}
