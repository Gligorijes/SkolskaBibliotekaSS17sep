"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Scanner } from "./scanner";
import { display, type Script } from "@/lib/translit";

export function QuickReturn({ script }: { script: Script }) {
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();

  async function handle(barcode: string) {
    const res = await fetch("/api/loans/return", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ barcode }),
    });
    const data = await res.json();
    setResult({
      ok: res.ok,
      text: res.ok
        ? `${data.title} – ${data.borrower} ${data.overdue ? "(" + display("kašnjenje", script) + ")" : ""}`
        : data.error ?? display("Greška.", script),
    });
    if (res.ok) router.refresh();
  }

  return (
    <div className="space-y-3">
      <Scanner script={script} label="Barkod primerka za razduženje" onScan={handle} />
      {result && (
        <p role="status" className={`rounded-lg p-3 text-sm ${result.ok ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200"}`}>
          {result.text}
        </p>
      )}
    </div>
  );
}
