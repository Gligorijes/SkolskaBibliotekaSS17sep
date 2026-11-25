"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Scanner } from "./scanner";
import { Button } from "./ui/button";
import { FormMessage } from "./form-message";
import { display, type Script } from "@/lib/translit";
import { formatDate } from "@/lib/dates";

/** Tok izdavanja u 3 koraka: kartica → barkod → potvrda. */
export function QuickLoan({ script }: { script: Script }) {
  const [member, setMember] = useState("");
  const [barcode, setBarcode] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function confirm() {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberNumber: member, barcode }),
      });
      const data = await res.json();
      setResult({
        ok: res.ok,
        text: res.ok
          ? `${data.borrower} – ${data.book} · ${display("rok", script)} ${formatDate(data.dueAt)}`
          : data.error ?? display("Greška.", script),
      });
      if (res.ok) {
        setMember("");
        setBarcode("");
        router.refresh();
      }
    } catch {
      setResult({ ok: false, text: display("Greška pri izdavanju.", script) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
        <Step n={1} active={!member} done={!!member} label={display("Članska kartica", script)} />
        <span aria-hidden className="text-navy-300">→</span>
        <Step n={2} active={!!member && !barcode} done={!!barcode} label={display("Barkod knjige", script)} />
        <span aria-hidden className="text-navy-300">→</span>
        <Step n={3} active={!!member && !!barcode} done={false} label={display("Potvrda", script)} />
      </div>

      <Scanner script={script} label="Članska kartica" onScan={setMember} />
      {member && (
        <p className="text-sm"><strong>{display("Učenik", script)}:</strong> {member}</p>
      )}
      {member && <Scanner script={script} label="Barkod primerka" onScan={setBarcode} />}
      {barcode && <p className="text-sm"><strong>{display("Primerak", script)}:</strong> {barcode}</p>}
      {member && barcode && (
        <Button onClick={confirm} disabled={loading} className="w-full">
          {loading ? display("Izdavam...", script) : display("Potvrdi pozajmicu", script)}
        </Button>
      )}
      {result && <FormMessage kind={result.ok ? "success" : "error"}>{result.text}</FormMessage>}
    </div>
  );
}

function Step({ n, active, done, label }: { n: number; active: boolean; done: boolean; label: string }) {
  return (
    <span
      aria-current={active ? "step" : undefined}
      aria-label={`${n}. ${label} – ${done ? "završeno" : active ? "trenutno" : "predstojeći"}`}
      className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs ${active ? "bg-school-700 text-white" : done ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200" : "bg-slate-100 text-navy-500 dark:text-navy-400 dark:bg-slate-800"}`}>
      {done ? "✓" : n}. <span aria-hidden>{label}</span>
    </span>
  );
}
