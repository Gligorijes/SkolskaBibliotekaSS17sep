"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { StepUpPrompt } from "@/components/step-up-prompt";
import { useStepUpRequest } from "@/lib/use-step-up";
import { display, type Script } from "@/lib/translit";
import { useDeferredEffect } from "@/lib/use-deferred-effect";

interface Preview {
  fromYear: string;
  toYear: string;
  promoted: Array<{ id: string; name: string; from: string; to: string }>;
  graduating: Array<{ id: string; name: string; hasOverdue: boolean }>;
  warnings: Array<{ id: string; name: string; reason: string }>;
}

interface Snapshot {
  id: string;
  operation: string;
  createdAt: string;
  expiresAt: string;
  undoneAt: string | null;
}

export function YearTransition({ script }: { script: Script }) {
  const router = useRouter();
  const { request, challenge, confirm, cancel, busy, error, setError } = useStepUpRequest();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/admin/transition/preview", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setPreview(data as Preview);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally {
      setLoading(false);
    }
  }, [setError]);

  const loadSnapshots = useCallback(async () => {
    const res = await apiFetch("/api/admin/transition");
    if (res.ok) {
      const data = await res.json();
      setSnapshots((data.items ?? []) as Snapshot[]);
    }
  }, []);

  useDeferredEffect(loadPreview);
  useDeferredEffect(loadSnapshots);

  function execute() {
    setMessage("");
    void request(
      () => apiFetch("/api/admin/transition", { method: "POST" }),
      (data) => {
        setMessage(display(`Prelazak u ${String(data.preview ? (data.preview as Preview).toYear : "")} je izvršen.`, script));
        void loadSnapshots();
        router.refresh();
      },
    );
  }

  function undo(id: string) {
    setMessage("");
    void request(
      () => apiFetch(`/api/admin/transition/${id}/undo`, { method: "POST" }),
      () => {
        setMessage(display("Prelazak je poništen.", script));
        void loadSnapshots();
        void loadPreview();
        router.refresh();
      },
    );
  }

  if (loading) return <p className="card p-6">{display("Učitava se...", script)}</p>;

  return (
    <div className="space-y-5">
      {challenge && (
        <StepUpPrompt script={script} busy={busy} error={error} onConfirm={confirm} onCancel={cancel} />
      )}
      {!challenge && error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{display(error, script)}</p>}
      {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}

      {preview && (
        <>
          <div className="card p-5">
            <h2 className="text-lg font-bold">
              {display("Prelazak", script)}: {preview.fromYear} → {preview.toYear}
            </h2>
            <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
              {display("Ovo je pregled. Promene se vrše samo nakon potvrde uz ponovnu prijavu.", script)}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div className="rounded-xl bg-school-50 p-3 dark:bg-slate-800">
                <p className="text-xl font-bold">{preview.promoted.length}</p>
                <p className="text-xs text-navy-500 dark:text-navy-400">{display("Prelaze u viši razred", script)}</p>
              </div>
              <div className="rounded-xl bg-gold-50 p-3 dark:bg-amber-950/50">
                <p className="text-xl font-bold">{preview.graduating.length}</p>
                <p className="text-xs text-navy-500 dark:text-navy-400">{display("Završavaju školovanje", script)}</p>
              </div>
              <div className="rounded-xl bg-red-50 p-3 dark:bg-red-950/50">
                <p className="text-xl font-bold">{preview.warnings.length}</p>
                <p className="text-xs text-navy-500 dark:text-navy-400">{display("Upozorenja", script)}</p>
              </div>
            </div>
            <Button className="mt-4" variant="gold" onClick={execute} disabled={busy}>
              {busy ? display("Sačekajte...", script) : display("Potvrdi i izvrši prelazak", script)}
            </Button>
          </div>

          <section className="card p-5">
            <h2 className="text-lg font-bold">{display("Učenici koje prelaze", script)}</h2>
            <div className="mt-3 max-h-72 overflow-y-auto divide-y text-sm">
              {preview.promoted.length === 0 && <p className="py-3 text-navy-500 dark:text-navy-400">{display("Nema učenika za prelazak.", script)}</p>}
              {preview.promoted.map((p) => (
                <div key={p.id} className="flex justify-between gap-3 py-2">
                  <span>{p.name}</span>
                  <span className="text-navy-500 dark:text-navy-400">{p.from} → {p.to}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-lg font-bold">{display("Maturanti", script)}</h2>
            <p className="mt-1 text-xs text-navy-500 dark:text-navy-400">
              {display("Arhiviraju se samo ako su vratili sve knjige.", script)}
            </p>
            <div className="mt-3 max-h-72 overflow-y-auto divide-y text-sm">
              {preview.graduating.map((g) => (
                <div key={g.id} className="flex justify-between gap-3 py-2">
                  <span>{g.name}</span>
                  <span className={g.hasOverdue ? "text-red-600" : "text-emerald-600"}>
                    {g.hasOverdue ? display("Ima nerazdužene knjige", script) : display("Sve vraćeno", script)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {preview.warnings.length > 0 && (
            <section className="card p-5">
              <h2 className="text-lg font-bold">{display("Upozorenja", script)}</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {preview.warnings.map((w) => (
                  <li key={w.id} className="rounded-lg bg-red-50 p-2 dark:bg-red-950/50">
                    {w.name}: {display(w.reason, script)}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Istorija prelazaka (undo 24h)", script)}</h2>
        <div className="mt-3 divide-y text-sm">
          {snapshots.length === 0 && <p className="py-3 text-navy-500 dark:text-navy-400">{display("Nema zabeleženih prelazaka.", script)}</p>}
          {snapshots.map((s) => {
            const expired = new Date(s.expiresAt) < new Date();
            const canUndo = !s.undoneAt && !expired;
            return (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>{s.operation.replace("year_transition:", "")}</span>
                <span className="text-xs text-navy-500 dark:text-navy-400">
                  {new Date(s.createdAt).toLocaleString("sr-RS")}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!canUndo || busy}
                  onClick={() => undo(s.id)}
                >
                  {s.undoneAt ? display("Poništeno", script) : expired ? display("Rok istekao", script) : display("Vrati", script)}
                </Button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
