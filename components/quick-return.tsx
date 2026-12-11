"use client";

import { apiFetch } from "@/lib/api-client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Scanner } from "./scanner";
import { FormMessage } from "./form-message";
import { display, type Script } from "@/lib/translit";

export function QuickReturn({ script }: { script: Script }) {
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handle(barcode: string) {
    if (loading) return; // zaštita od duplog skena
    setLoading(true);
    try {
      const res = await apiFetch("/api/loans/return", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barcode }),
      });
      const data = await res.json();
      setResult({
        ok: res.ok,
        text: res.ok
          ? `${data.title} – ${data.borrower} ${data.overdue ? "(" + display("kašnjenje", script) + ")" : ""}`
          : display(data.error ?? "Greška.", script),
      });
      if (res.ok) router.refresh();
    } catch {
      setResult({ ok: false, text: display("Greška pri razduživanju.", script) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <Scanner script={script} label="Barkod primerka za razduženje" onScan={handle} disabled={loading} />
      {loading && <p role="status" className="text-sm text-navy-500 dark:text-navy-400">{display("Vraćam...", script)}</p>}
      {result && <FormMessage kind={result.ok ? "success" : "error"}>{result.text}</FormMessage>}
    </div>
  );
}
