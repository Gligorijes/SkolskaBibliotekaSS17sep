"use client";

import { useState } from "react";
import { QuickLoan } from "./quick-loan";
import { QuickReturn } from "./quick-return";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";

type Tab = "issue" | "return";

/** Brze akcije – ARIA tab obrazac sa navigacijom strelicama (APG). */
export function ActionTabs({ script }: { script: Script }) {
  const [tab, setTab] = useState<Tab>("issue");

  function onKeyDown(e: React.KeyboardEvent, t: Tab) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next: Tab = t === "issue" ? "return" : "issue";
    setTab(next);
    // Fokus pratimo preko ID-ja tabova.
    requestAnimationFrame(() => document.getElementById(`tab-${next}`)?.focus());
  }

  return (
    <div>
      <div className="mb-3 flex gap-2" role="tablist" aria-label={display("Brze akcije", script)}>
        {(["issue", "return"] as const).map((t) => (
          <button
            key={t}
            id={`tab-${t}`}
            role="tab"
            aria-controls={`panel-${t}`}
            aria-selected={tab === t}
            tabIndex={tab === t ? 0 : -1}
            onKeyDown={(e) => onKeyDown(e, t)}
            onClick={() => setTab(t)}
            className={cn(
              "min-h-touch rounded-lg px-5 text-sm font-semibold transition-colors",
              tab === t
                ? "bg-brand-700 text-white shadow-sm dark:bg-brand-400 dark:text-navy-950"
                : "border border-navy-200 bg-white text-navy-700 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-200 dark:hover:bg-navy-800",
            )}
          >
            {display(t === "issue" ? "Izdaj" : "Vrati", script)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={0}>
        {tab === "issue" ? <QuickLoan script={script} /> : <QuickReturn script={script} />}
      </div>
    </div>
  );
}
