"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookmarkPlus, Check, Loader2 } from "lucide-react";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";

/** Kompaktna rezervacija direktno sa kartice knjige (za nedostupne naslove). */
export function QuickReserve({
  bookId,
  script,
  className,
}: {
  bookId: string;
  script: Script;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const router = useRouter();

  async function reserve() {
    setState("loading");
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId }),
      });
      if (!res.ok) throw new Error();
      setState("done");
      router.refresh();
    } catch {
      setState("error");
    }
  }

  const label =
    state === "done"
      ? display("Rezervisano", script)
      : state === "error"
        ? display("Pokušaj ponovo", script)
        : display("Rezerviši", script);

  return (
    <button
      type="button"
      onClick={reserve}
      disabled={state === "loading" || state === "done"}
      aria-label={`${label}: ${display("rezervacija knjige", script)}`}
      title={label}
      className={cn(
        "grid h-9 w-9 place-items-center rounded-full border bg-white/95 text-navy-700 shadow-soft backdrop-blur transition",
        "hover:border-brand-300 hover:text-brand-600 active:scale-95 disabled:opacity-70",
        "dark:border-navy-700 dark:bg-navy-900/95 dark:text-navy-100 dark:hover:text-brand-300",
        state === "done" && "border-emerald-300 text-emerald-600 dark:border-emerald-500/40 dark:text-emerald-300",
        state === "error" && "border-red-300 text-red-600 dark:border-red-500/40 dark:text-red-300",
        className,
      )}
    >
      {state === "loading" ? (
        <Loader2 size={16} className="animate-spin" aria-hidden />
      ) : state === "done" ? (
        <Check size={16} aria-hidden />
      ) : (
        <BookmarkPlus size={16} aria-hidden />
      )}
    </button>
  );
}
