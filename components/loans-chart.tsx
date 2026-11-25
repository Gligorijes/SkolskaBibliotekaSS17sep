"use client";

import dynamic from "next/dynamic";
import { BarChart3 } from "lucide-react";
import { display, type Script } from "@/lib/translit";

/**
 * Grafikon se učitava samo kada postoje podataka. `recharts` ostaje van
 * početnog JS paketa i ne usporava katalog i javne stranice.
 */
const LoansChartInner = dynamic(
  () => import("./loans-chart-inner").then((mod) => mod.LoansChartInner),
  { ssr: false, loading: () => <div className="skeleton h-56 w-full" aria-hidden /> },
);

export function LoansChart({ data, script }: { data: Array<{ mesec: string; broj: number }>; script: Script }) {
  if (data.length === 0) {
    return (
      <div className="flex h-56 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-navy-200 text-center dark:border-navy-700">
        <BarChart3 size={22} className="text-navy-300 dark:text-navy-500" aria-hidden />
        <p className="text-sm font-medium text-navy-600 dark:text-navy-300">{display("Nema podataka o pozajmicama.", script)}</p>
        <p className="max-w-xs text-xs leading-relaxed text-navy-500 dark:text-navy-400">
          {display("Grafikon se prikazuje kada budu evidentirane pozajmice.", script)}
        </p>
      </div>
    );
  }

  return <LoansChartInner data={data} script={script} />;
}
