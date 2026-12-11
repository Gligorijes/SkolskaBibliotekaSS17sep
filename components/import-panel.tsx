"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { StepUpPrompt } from "@/components/step-up-prompt";
import { useStepUpRequest } from "@/lib/use-step-up";
import { display, type Script } from "@/lib/translit";
import { useDeferredEffect } from "@/lib/use-deferred-effect";

type BookField = "title" | "authors" | "publisher" | "publishYear" | "isbn" | "udk" | "category" | "pages" | "description" | "language";

const FIELD_LABELS: Record<BookField, string> = {
  title: "Naslov", authors: "Autori", publisher: "Izdavač", publishYear: "Godina",
  isbn: "ISBN", udk: "UDK/Signatura", category: "Kategorija", pages: "Broj strana",
  description: "Opis", language: "Jezik",
};

interface Analysis {
  headers: Array<{ key: string; label: string }>;
  suggestedMapping: Record<string, BookField>;
  sampleRows: Array<Record<string, string>>;
}

interface Preview {
  total: number;
  valid: Array<{ title: string; authors: string; isbn?: string }>;
  errors: Array<{ row: number; message: string }>;
  sanitizedCount: number;
}

interface Batch {
  id: string;
  fileName: string;
  onConflict: string;
  totalRows: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  errorCount: number;
  expiresAt: string;
  undoneAt: string | null;
  createdAt: string;
}

export function ImportPanel({ script }: { script: Script }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [mapping, setMapping] = useState<Record<string, BookField>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [onConflict, setOnConflict] = useState<"skip" | "update">("skip");
  const [result, setResult] = useState<string>("");
  const [history, setHistory] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(false);
  const { request, challenge, confirm, cancel, busy, error, setError } = useStepUpRequest();

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiFetch("/api/admin/import?history=1");
      if (res.ok) {
        const data = (await res.json()) as { batches: Batch[] };
        setHistory(data.batches);
      }
    } catch { /* istorija je neobavezna */ }
  }, []);

  useDeferredEffect(loadHistory);

  function resetFile() {
    setFile(null);
    setAnalysis(null);
    setMapping({});
    setPreview(null);
    setResult("");
    if (inputRef.current) inputRef.current.value = "";
  }

  function buildForm(mode: string): FormData | null {
    if (!file) return null;
    const form = new FormData();
    form.set("file", file);
    form.set("mode", mode);
    const clean: Record<string, BookField> = {};
    for (const [k, v] of Object.entries(mapping)) if (v) clean[k] = v;
    form.set("mapping", JSON.stringify(clean));
    form.set("onConflict", onConflict);
    return form;
  }

  async function analyze() {
    const form = buildForm("analyze");
    if (!form) return;
    setLoading(true);
    setError("");
    setPreview(null);
    setResult("");
    try {
      const res = await apiFetch("/api/admin/import", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      const a = data as Analysis;
      setAnalysis(a);
      setMapping(a.suggestedMapping ?? {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally {
      setLoading(false);
    }
  }

  async function doPreview() {
    const form = buildForm("preview");
    if (!form) return;
    setLoading(true);
    setError("");
    setResult("");
    try {
      const res = await apiFetch("/api/admin/import", { method: "POST", body: form });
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
    const form = buildForm("commit");
    if (!form) return;
    setError("");
    void request(
      () => apiFetch("/api/admin/import", { method: "POST", body: form }),
      (data) => {
        setResult(display(`Uvezeno: ${data.inserted} novih, ažurirano: ${data.updated}, preskočeno: ${data.skipped}.`, script));
        setPreview(null);
        resetFile();
        void loadHistory();
      },
    );
  }

  function undo(id: string) {
    setError("");
    void request(
      () => apiFetch(`/api/admin/import/${id}/undo`, { method: "POST" }),
      () => {
        setResult(display("Uvoz je poništen.", script));
        void loadHistory();
      },
    );
  }

  const mappedTargets = Object.values(mapping).filter(Boolean);
  const mappingValid = mappedTargets.includes("title") && mappedTargets.includes("authors");

  return (
    <div className="space-y-5">
      {challenge && (
        <StepUpPrompt script={script} busy={busy} error={error} onConfirm={confirm} onCancel={cancel} />
      )}
      {!challenge && error && <p role="alert" className="status-error">{display(error, script)}</p>}
      {result && <p role="status" className="status-ok">{result}</p>}

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Uvoz knjiga", script)}</h2>
        <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
          {display("Podržani formati: CSV i XLSX. Zaglavlja se mogu ručno mapirati pre uvoza.", script)}
        </p>
        <div className="mt-4">
          <label htmlFor="import-file" className="mb-1 block text-sm font-medium">{display("Izaberite fajl", script)}</label>
          <input
            ref={inputRef}
            id="import-file"
            type="file"
            accept=".csv,.xlsx,.xlsm,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="input w-full"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); setAnalysis(null); setMapping({}); setPreview(null); setResult(""); }}
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={analyze} disabled={!file || loading || busy}>
            {loading ? display("Čitam fajl...", script) : display("Učitaj kolone", script)}
          </Button>
          {analysis && (
            <Button variant="outline" onClick={doPreview} disabled={!mappingValid || loading || busy}>
              {loading ? display("Proveravam...", script) : display("Prikaži pregled", script)}
            </Button>
          )}
          <a href="/api/admin/import?format=csv" className={buttonVariants({ variant: "outline" })}>
            {display("Preuzmi katalog (CSV)", script)}
          </a>
        </div>
      </section>

      {analysis && (
        <section className="card p-5">
          <h2 className="text-lg font-bold">{display("Mapiranje kolona", script)}</h2>
          <p className="mt-1 text-xs text-navy-500 dark:text-navy-400">
            {display("Obavezno je mapirati naslov i autore. Ostala polja su opciona.", script)}
          </p>
          <div className="mt-3 space-y-2">
            {analysis.headers.map((h) => (
              <div key={h.key} className="grid gap-2 sm:grid-cols-[1fr_1fr] sm:items-center">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{h.label}</p>
                  <p className="truncate text-xs text-navy-500 dark:text-navy-400">
                    {analysis.sampleRows.map((r) => r[h.key]).filter(Boolean).slice(0, 2).join(" · ") || "—"}
                  </p>
                </div>
                <select
                  className="input"
                  value={mapping[h.key] ?? ""}
                  aria-label={display(`Mapiraj kolonu ${h.label}`, script)}
                  onChange={(e) => setMapping((m) => ({ ...m, [h.key]: e.target.value as BookField }))}
                >
                  <option value="">{display("— Ignoriši —", script)}</option>
                  {(Object.keys(FIELD_LABELS) as BookField[]).map((val) => (
                    <option key={val} value={val}>{display(FIELD_LABELS[val], script)}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          {!mappingValid && (
            <p role="alert" className="status-error mt-3">
              {display("Mapirajte bar naslov i autore da biste nastavili.", script)}
            </p>
          )}
        </section>
      )}

      {preview && (
        <section className="card p-5">
          <h2 className="text-lg font-bold">{display("Pregled uvoza", script)}</h2>
          <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl bg-school-50 p-3 dark:bg-slate-800">
              <p className="text-xl font-bold">{preview.total}</p>
              <p className="text-xs text-navy-500 dark:text-navy-400">{display("Redova ukupno", script)}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/40">
              <p className="text-xl font-bold">{preview.valid.length}</p>
              <p className="text-xs text-navy-500 dark:text-navy-400">{display("Važećih", script)}</p>
            </div>
            <div className="rounded-xl bg-red-50 p-3 dark:bg-red-950/40">
              <p className="text-xl font-bold">{preview.errors.length}</p>
              <p className="text-xs text-navy-500 dark:text-navy-400">{display("Grešaka", script)}</p>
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
                <span className="text-xs text-navy-500 dark:text-navy-400">{r.authors}{r.isbn ? ` · ${r.isbn}` : ""}</span>
              </div>
            ))}
          </div>

          <fieldset className="mt-4">
            <legend className="mb-2 text-sm font-medium">{display("Ako ISBN već postoji", script)}</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" name="onConflict" value="skip" checked={onConflict === "skip"}
                  onChange={() => setOnConflict("skip")} />
                {display("Preskoči", script)}
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="onConflict" value="update" checked={onConflict === "update"}
                  onChange={() => setOnConflict("update")} />
                {display("Ažuriraj podatke", script)}
              </label>
            </div>
          </fieldset>

          <Button className="mt-4" variant="gold" onClick={commit} disabled={busy || preview.valid.length === 0}>
            {busy ? display("Čekam potvrdu...", script) : display(`Uvezi ${preview.valid.length} knjiga`, script)}
          </Button>
          <p className="mt-2 text-xs text-navy-500 dark:text-navy-400">
            {display("Za upis je obavezna ponovna potvrda identiteta. Uvoz se može poništiti u roku od 24h.", script)}
          </p>
        </section>
      )}

      {history.length > 0 && (
        <section className="card p-5">
          <h2 className="text-lg font-bold">{display("Istorija uvoza", script)}</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-navy-500 dark:text-navy-400">
                <tr>
                  <th className="p-2">{display("Fajl", script)}</th>
                  <th className="p-2">{display("Datum", script)}</th>
                  <th className="p-2">{display("Novih", script)}</th>
                  <th className="p-2">{display("Ažurirano", script)}</th>
                  <th className="p-2">{display("Status", script)}</th>
                  <th className="p-2"><span className="sr-only">{display("Akcija", script)}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {history.map((b) => {
                  const expired = new Date(b.expiresAt) < new Date();
                  return (
                    <tr key={b.id}>
                      <td className="max-w-40 truncate p-2" title={b.fileName}>{b.fileName}</td>
                      <td className="p-2 text-xs">{new Date(b.createdAt).toLocaleString("sr-RS")}</td>
                      <td className="p-2">{b.insertedCount}</td>
                      <td className="p-2">{b.updatedCount}</td>
                      <td className="p-2 text-xs">
                        {b.undoneAt ? display("Poništen", script) : expired ? display("Istekao", script) : display("Aktivan", script)}
                      </td>
                      <td className="p-2 text-right">
                        {!b.undoneAt && !expired && (
                          <button type="button" onClick={() => undo(b.id)} disabled={busy}
                            className="text-xs text-red-700 underline hover:no-underline dark:text-red-300">
                            {display("Poništi", script)}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
