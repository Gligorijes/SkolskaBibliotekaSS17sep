"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { catchError, type ErrorInfo } from "next/error";
import { display, resolveScript, type Script, DEFAULT_SCRIPT } from "@/lib/translit";

const subscribe = () => () => {};
const serverScript: Script = DEFAULT_SCRIPT;
const getServerScript = () => serverScript;
function clientScript(): Script {
  const cookie = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("sb_script="))
    ?.slice("sb_script=".length);
  return resolveScript(cookie);
}

/**
 * Granularni error boundary za klijentske komponente (SearchBar, QuickLoan,
 * QuickReserve...). `app/error.tsx` hvata greške segmenata, ali JS greška
 * unutar client komponente inače ostavlja ekran bez sadržaja — ovaj wrapper
 * je u `AppFrame` pa pokriva sve stranice.
 *
 * Koristi Next 16 `catchError` (vidi node_modules/next/dist/docs/.../10-error-handling.md).
 */
function ErrorBoundaryFallback(_props: Record<string, unknown>, { error, retry }: ErrorInfo) {
  // SSR i prvi klijentski render koriste latinicu; useSyncExternalStore
  // zatim usklađuje pismo iz kolačića bez hydration mismatch-a.
  const script = useSyncExternalStore(subscribe, clientScript, getServerScript);

  const digest =
    error && typeof error === "object" && "digest" in error
      ? String((error as { digest?: string }).digest ?? "")
      : "";

  return (
    <div className="reveal mx-auto max-w-xl space-y-5 py-10">
      <div className="card relative overflow-hidden space-y-3 p-6" role="alert">
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-red-400/10 blur-2xl" />
        <p className="eyebrow">{display("Došlo je do greške", script)}</p>
        <h1 className="page-title">{display("Ovaj deo stranice se nije učitao", script)}</h1>
        <p className="status-error font-semibold">
          {display("Dešava se samo povremeno — ostatak aplikacije i dalje radi.", script)}
        </p>
        <p className="section-intro">
          {display("Pokušajte ponovo. Ako se greška ponavlja, osvežite stranicu ili obavestite bibliotekara.", script)}
        </p>
        {digest ? (
          <p className="font-mono text-xs text-navy-500 dark:text-navy-400">
            {display("Referenca", script)}: {digest}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={retry} className="btn btn-primary">
            {display("Pokušaj ponovo", script)}
          </button>
          <Link href="/" className="btn btn-outline">
            {display("Početna", script)}
          </Link>
          <Link href="/katalog" className="btn btn-outline">
            {display("Katalog", script)}
          </Link>
        </div>
      </div>
    </div>
  );
}

export const ErrorBoundary = catchError(ErrorBoundaryFallback);
