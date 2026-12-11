"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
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

/** Lokalizovana zamena za podrazumevanu Next.js grešku. */
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  // SSR i prvi klijentski render koriste latinicu; useSyncExternalStore
  // zatim usklađuje pismo iz kolačića bez hydration mismatch-a.
  const script = useSyncExternalStore(subscribe, clientScript, getServerScript);

  const digest =
    error && typeof error === "object" && "digest" in error
      ? String((error as { digest?: string }).digest ?? "")
      : "";

  return (
    <div className="reveal mx-auto max-w-xl space-y-5 py-10">
      <div className="card relative overflow-hidden space-y-3 p-6">
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-red-400/10 blur-2xl" />
        <p className="eyebrow">{display("Došlo je do greške", script)}</p>
        <h1 className="page-title">{display("Stranica se nije mogla učitati", script)}</h1>
        <p className="section-intro">
          {display("Proverite mrežnu vezu i pokušajte ponovo. Ako se greška ponavlja, obavestite bibliotekara.", script)}
        </p>
        {digest ? (
          <p className="font-mono text-xs text-navy-500 dark:text-navy-400">
            {display("Referenca", script)}: {digest}
          </p>
        ) : null}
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
    </div>
  );
}
