"use client";

import { apiFetch } from "@/lib/api-client";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookmarkPlus, Check, Loader2 } from "lucide-react";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";

type ReserveState = "idle" | "done" | "error";

/**
 * Kompaktna rezervacija direktno sa kartice knjige (za nedostupne naslove).
 *
 * Optimistički UI: dok traje zahtev (React 19 async tranzicija + useOptimistic)
 * korisnik odmah vidi „Rezervisano“ i mini-toast; ako fetch padne, optimističko
 * stanje se automatski vraća (rollback) na „Pokušaj ponovo“ + error toast.
 */
export function QuickReserve({
  bookId,
  script,
  className,
}: {
  bookId: string;
  script: Script;
  className?: string;
}) {
  const [state, setState] = useState<ReserveState>("idle");
  const [optimistic, addOptimistic] = useOptimistic(state, (_current, next: ReserveState) => next);
  const [pending, startTransition] = useTransition();
  const [announcement, setAnnouncement] = useState("");
  const router = useRouter();

  const done = optimistic === "done";

  function reserve() {
    setState("idle");
    setAnnouncement("");
    startTransition(async () => {
      addOptimistic("done");
      setAnnouncement(display("Rezervacija se šalje…", script));
      try {
        const res = await apiFetch("/api/reservations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bookId }),
        });
        if (!res.ok) throw new Error();
        setState("done");
        setAnnouncement(display("Knjiga je rezervisana — pogledajte stranicu „Rezervacije“.", script));
        router.refresh();
      } catch {
        // Rollback: optimističko „done“ nestaje čim tranzicija završi sa state="error".
        setState("error");
        setAnnouncement(display("Rezervacija nije uspela — pokušajte ponovo.", script));
      }
    });
  }

  const label = done
    ? display("Rezervisano", script)
    : state === "error"
      ? display("Pokušaj ponovo", script)
      : display("Rezerviši", script);

  return (
    <span className={cn("relative inline-flex", className)}>
      <button
        type="button"
        onClick={reserve}
        disabled={pending || done}
        aria-pressed={done || undefined}
        aria-label={`${label}: ${display("rezervacija knjige", script)}`}
        title={label}
        className={cn(
          "grid h-11 w-11 place-items-center rounded-full border bg-white text-navy-700 shadow-card transition-colors",
          "hover:border-brand-300 hover:text-brand-600 active:scale-95 disabled:opacity-70",
          "dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100 dark:hover:text-brand-300",
          done && "border-emerald-300 text-emerald-600 dark:border-emerald-500/40 dark:text-emerald-300",
          state === "error" && !done && "border-red-300 text-red-600 dark:border-red-500/40 dark:text-red-300",
        )}
      >
        {pending ? (
          <Loader2 size={16} className="animate-spin" aria-hidden />
        ) : done ? (
          <Check size={16} aria-hidden />
        ) : (
          <BookmarkPlus size={16} aria-hidden />
        )}
      </button>
      {(done || state === "error") && announcement && (
        <span
          aria-hidden
          className={cn(
            "absolute -top-10 right-0 z-20 max-w-60 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium shadow-card",
            done
              ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950 dark:text-emerald-200"
              : "border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-950 dark:text-red-200",
          )}
        >
          {announcement}
        </span>
      )}
      {/* Trajna live zona — čitači ekrana prijavljuju i success i error bez dupliranja (vizuelni toast je aria-hidden). */}
      <p aria-live="polite" className="sr-only">{announcement}</p>
    </span>
  );
}
