import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { display, type Script } from "@/lib/translit";
import { Preferences } from "./preferences";
import { DesktopNav } from "./desktop-nav";
import { AppContainer } from "./app-container";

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
    <header className="sticky top-0 z-40 border-b border-navy-200/70 bg-cream-50/90 shadow-[0_1px_12px_rgba(17,45,94,0.06)] backdrop-blur-xl dark:border-navy-800/80 dark:bg-navy-950/90">
      {/* Tanka linija u bojama logotipa: mornarsko-plava → tirkiz */}
      <div aria-hidden className="h-1 w-full bg-gradient-to-r from-brand-700 via-brand-500 to-accent-400" />
      <AppContainer className="flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-2.5 rounded-2xl p-1 transition hover:bg-navy-50 focus-visible:outline-none dark:hover:bg-navy-900"
          aria-label={`${t("schoolName", script)} – ${t("library", script)}`}
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-white to-cream-100 shadow-card ring-1 ring-navy-200/80 transition duration-200 group-hover:scale-[1.03] dark:from-navy-800 dark:to-navy-900 dark:ring-navy-700">
            {/* eslint-disable-next-line @next/next/no-img-element -- CSP blokira inline stilove koje next/image ubacuje */}
            <img
              src="/skola-logo.png"
              alt=""
              width={40}
              height={40}
              aria-hidden
              className="h-9 w-9 rounded-xl object-contain"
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
              className="btn btn-primary min-h-touch px-3 text-sm shadow-brand-glow"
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
              className="inline-flex min-h-touch items-center gap-2 rounded-xl border border-navy-200/80 bg-white/80 px-2.5 py-2 text-sm font-semibold text-navy-800 shadow-sm transition duration-200 hover:-translate-y-px hover:border-brand-300 hover:text-brand-700 hover:shadow-card sm:px-3 dark:border-navy-700 dark:bg-navy-900/90 dark:text-navy-100 dark:hover:border-brand-500/50"
              aria-label={display("Moj profil", script)}
            >
              <span
                aria-hidden
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-[11px] font-bold text-white shadow-sm"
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
      </AppContainer>

      {/* Navigacija u sopstvenom redu na desktopu — stavke ostaju u jednom redu bez prelamanja. */}
      <div className="hidden border-t border-navy-100/80 bg-white/35 dark:border-navy-800/70 dark:bg-navy-950/35 md:block">
        <AppContainer className="px-2">
          <DesktopNav script={script} role={user?.role} />
        </AppContainer>
      </div>
    </header>
  );
}
