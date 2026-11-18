"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { StepUpPrompt } from "@/components/step-up-prompt";
import { useStepUpRequest } from "@/lib/use-step-up";
import { display, type Script } from "@/lib/translit";

interface Preview {
  total: number;
  valid: Array<{ title: string; authors: string; isbn?: string }>;
  errors: Array<{ row: number; message: string }>;
  sanitizedCount: number;
}

export function ImportPanel({ script }: { script: Script }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const { request, challenge, confirm, cancel, busy, error, setError } = useStepUpRequest();

  async function doPreview() {
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("mode", "preview");
      const res = await fetch("/api/admin/import", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setPreview(data as Preview);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally {
      setLoading(false);
    }
  }

  function commit() {
    if (!file) return;
    setError("");
    const form = new FormData();
    form.set("file", file);
    form.set("mode", "commit");
    void request(
      () => fetch("/api/admin/import", { method: "POST", body: form }),
      () => {
        setPreview(null);
        setFile(null);
        if (inputRef.current) inputRef.current.value = "";
      },
    );
  }

  return (
    <div className="space-y-5">
      {challenge && (
        <StepUpPrompt script={script} busy={busy} error={error} onConfirm={confirm} onCancel={cancel} />
      )}
      {!challenge && error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{display(error, script)}</p>}

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Uvoz knjiga", script)}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {display("Podržani formati: CSV i XLSX. Zaglavlje može biti na srpskom ili engleskom. Pre upisa se prikazuje pregled.", script)}
        </p>
        <div className="mt-4">
          <label htmlFor="import-file" className="mb-1 block text-sm font-medium">
            {display("Izaberite fajl", script)}
          </label>
          <input
            ref={inputRef}
            id="import-file"
            type="file"
            accept=".csv,.xlsx,.xlsm,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="input w-full"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
            }}
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={doPreview} disabled={!file || loading}>
            {loading ? display("Čitam fajl...", script) : display("Prikaži pregled", script)}
          </Button>
          <a
            href="/api/admin/import?format=csv"
            className="inline-flex min-h-touch items-center rounded-xl border px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {display("Preuzmi katalog (CSV)", script)}
          </a>
        </div>
      </section>

      {preview && (
        <section className="card p-5">
          <h2 className="text-lg font-bold">{display("Pregled uvoza", script)}</h2>
          <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl bg-school-50 p-3 dark:bg-slate-800">
              <p className="text-xl font-bold">{preview.total}</p>
              <p className="text-xs text-slate-500">{display("Redova ukupno", script)}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/40">
              <p className="text-xl font-bold">{preview.valid.length}</p>
              <p className="text-xs text-slate-500">{display("Važećih", script)}</p>
            </div>
            <div className="rounded-xl bg-red-50 p-3 dark:bg-red-950/40">
              <p className="text-xl font-bold">{preview.errors.length}</p>
              <p className="text-xs text-slate-500">{display("Grešaka", script)}</p>
            </div>
          </div>
          {preview.sanitizedCount > 0 && (
            <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              {display(`Zaštićeno od CSV formula injection: ${preview.sanitizedCount} polja.`, script)}
            </p>
          )}
          {preview.errors.length > 0 && (
            <ul className="mt-3 max-h-40 overflow-y-auto space-y-1 text-xs text-red-700 dark:text-red-300">
              {preview.errors.slice(0, 20).map((e) => (
                <li key={e.row}>{display(`Red ${e.row}: ${e.message}`, script)}</li>
              ))}
            </ul>
          )}
          <div className="mt-3 max-h-52 overflow-y-auto divide-y text-sm">
            {preview.valid.slice(0, 20).map((r, i) => (
              <div key={i} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{r.title}</span>
                <span className="text-xs text-slate-500">{r.authors}{r.isbn ? ` · ${r.isbn}` : ""}</span>
              </div>
            ))}
          </div>
          <Button className="mt-4" variant="gold" onClick={commit} disabled={busy || preview.valid.length === 0}>
            {busy ? display("Čekam potvrdu...", script) : display(`Uvezi ${preview.valid.length} knjiga`, script)}
          </Button>
          <p className="mt-2 text-xs text-slate-500">
            {display("Za upis je obavezna ponovna potvrda identiteta.", script)}
          </p>
        </section>
      )}
    </div>
  );
}
