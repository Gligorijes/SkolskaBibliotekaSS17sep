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
    <div id="brze-akcije" className="scroll-mt-36">
      <div className="mb-3 inline-flex gap-1 rounded-2xl border border-navy-200/80 bg-navy-100/70 p-1 shadow-card dark:border-navy-800 dark:bg-navy-900/70" role="tablist" aria-label={display("Brze akcije", script)}>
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
              "min-h-touch rounded-xl px-5 text-sm font-semibold transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out-soft",
              tab === t
                ? "bg-brand-700 text-white shadow-brand-glow dark:bg-brand-400 dark:text-navy-950"
                : "text-navy-600 hover:bg-white hover:text-navy-900 hover:shadow-card dark:text-navy-300 dark:hover:bg-navy-800 dark:hover:text-white",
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
