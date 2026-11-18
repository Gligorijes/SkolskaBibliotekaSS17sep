"use client";

import { useState } from "react";
import { QuickLoan } from "./quick-loan";
import { QuickReturn } from "./quick-return";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";

export function ActionTabs({ script }: { script: Script }) {
  const [tab, setTab] = useState<"issue" | "return">("issue");
  return (
    <div>
      <div className="mb-3 flex gap-2" role="tablist" aria-label={display("Brze akcije", script)}>
        {(["issue", "return"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("min-h-touch rounded-xl px-4 text-sm font-medium", tab === t ? "bg-school-700 text-white" : "border")}
          >
            {display(t === "issue" ? "Izdaj" : "Vrati", script)}
          </button>
        ))}
      </div>
      {tab === "issue" ? <QuickLoan script={script} /> : <QuickReturn script={script} />}
    </div>
  );
}
