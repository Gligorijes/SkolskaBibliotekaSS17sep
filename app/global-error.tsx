"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import "./globals.css";
import { display, resolveScript, type Script, DEFAULT_SCRIPT } from "@/lib/translit";
import { Button, buttonVariants } from "@/components/ui/button";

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
            <Button type="button" onClick={retry}>
              {display("Pokušaj ponovo", script)}
            </Button>
            <Link href="/" className={buttonVariants({ variant: "outline" })}>
              {display("Početna", script)}
            </Link>
            <Link href="/katalog" className={buttonVariants({ variant: "outline" })}>
              {display("Katalog", script)}
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
