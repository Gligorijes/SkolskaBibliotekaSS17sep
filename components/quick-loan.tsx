"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Scanner } from "./scanner";
import { Button } from "./ui/button";
import { display, type Script } from "@/lib/translit";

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
          ? `${data.borrower} – ${data.book} · ${display("rok", script)} ${new Date(data.dueAt).toLocaleDateString("sr-RS")}`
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
      <div className="flex items-center gap-2 text-sm font-medium">
        <Step n={1} active={!member} done={!!member} label={display("Članska kartica", script)} />
        <span className="text-slate-300">→</span>
        <Step n={2} active={!!member && !barcode} done={!!barcode} label={display("Barkod knjige", script)} />
        <span className="text-slate-300">→</span>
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
      {result && (
        <p role="status" className={`rounded-lg p-3 text-sm ${result.ok ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200"}`}>
          {result.text}
        </p>
      )}
    </div>
  );
}

function Step({ n, active, done, label }: { n: number; active: boolean; done: boolean; label: string }) {
  return (
    <span className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs ${active ? "bg-school-700 text-white" : done ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200" : "bg-slate-100 text-slate-500 dark:bg-slate-800"}`}>
      {done ? "✓" : n}. {label}
    </span>
  );
}
