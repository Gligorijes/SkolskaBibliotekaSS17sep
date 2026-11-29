"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import "./globals.css";
import { display, type Script } from "@/lib/translit";

const subscribe = () => () => {};
const serverScript: Script = "latin";
const getServerScript = () => serverScript;
function clientScript(): Script {
  const cyrillic = document.cookie
    .split(";")
    .some((part) => part.trim() === "sb_script=cyrillic");
  return cyrillic ? "cyrillic" : "latin";
}

/**
 * Globalni error boundary: Next.js ovde ne renderuje root layout, pa stranica
 * mora sama da definiše `<html>` i `<body>` i uključi stilove.
 * Bez inline stilova – CSP i dalje koristi nonce za skripte.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const script = useSyncExternalStore(subscribe, clientScript, getServerScript);

  const digest =
    error && typeof error === "object" && "digest" in error
      ? String((error as { digest?: string }).digest ?? "")
      : "";

  return (
    <html lang={script === "cyrillic" ? "sr-Cyrl" : "sr-Latn"}>
      <body className="min-h-screen bg-navy-50 p-6 font-sans text-navy-900">
        <div className="mx-auto max-w-xl space-y-4 rounded-2xl bg-white p-6 shadow-sm">
          <p className="eyebrow">500</p>
          <h1 className="page-title">{display("Sistem je privremeno nedostupan", script)}</h1>
          <p className="section-intro">
            {display("Pokušajte ponovo. Ako greška ostane, obavestite bibliotekara i navedite referencu.", script)}
          </p>
          {digest ? <p className="font-mono text-xs">{digest}</p> : null}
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
      </body>
    </html>
  );
}
