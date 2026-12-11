"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { StepUpPrompt } from "@/components/step-up-prompt";
import { useStepUpRequest } from "@/lib/use-step-up";
import { display, type Script } from "@/lib/translit";
import { useDeferredEffect } from "@/lib/use-deferred-effect";

interface Status {
  archived: number;
  snapshots: number;
  tokens: number;
  attempts: number;
  oldSessions: number;
  retentionDays: number;
}

export function RetentionPanel({ script }: { script: Script }) {
  const { request, challenge, confirm, cancel, busy, error, setError } = useStepUpRequest();
  const [status, setStatus] = useState<Status | null>(null);
  const [days, setDays] = useState(365);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await apiFetch("/api/admin/retention");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      const next = data as Status;
      setStatus(next);
      setDays(next.retentionDays);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    }
  }, [setError]);

  useDeferredEffect(load);

  function run() {
    setMessage("");
    void request(
      () =>
        apiFetch("/api/admin/retention", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ retentionDays: days }),
        }),
      (data) => {
        setMessage(
          display(`Anonimizovano korisnika: ${String(data.anonymized ?? 0)}. Istekli podaci su obrisani.`, script),
        );
        void load();
      },
    );
  }

  return (
    <div className="space-y-5">
      {challenge && (
        <StepUpPrompt script={script} busy={busy} error={error} onConfirm={confirm} onCancel={cancel} />
      )}
      {!challenge && error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{display(error, script)}</p>}
      {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}

      <section className="card p-5 text-sm">
        <h2 className="text-lg font-bold">{display("Politika čuvanja", script)}</h2>
        <ul className="mt-3 list-inside list-disc space-y-1 text-navy-600 dark:text-navy-300">
          <li>{display("Istorija pozajmica: do razduženja i još godinu dana, zatim anonimizacija identiteta.", script)}</li>
          <li>{display("Audit log: 24 meseca (nepromenljiv).", script)}</li>
          <li>{display("Sesije i tokeni: do isteka (30 dana / 1 sat).", script)}</li>
          <li>{display("Pokušaji prijave: 30 dana.", script)}</li>
          <li>{display("Snapshot-i za undo: 24 sata.", script)}</li>
          <li>{display("Red mejlova: 90 dana.", script)}</li>
        </ul>
      </section>

      {status && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label={display("Stanje", script)}>
          {[
            [display("Za anonimizaciju", script), status.archived],
            [display("Istekli snapshot-i", script), status.snapshots],
            [display("Istekli tokeni", script), status.tokens],
            [display("Stari pokušaji", script), status.attempts],
            [display("Stare sesije", script), status.oldSessions],
          ].map(([label, value]) => (
            <div key={String(label)} className="card p-4">
              <p className="text-2xl font-bold text-brand-700 dark:text-brand-300">{value}</p>
              <p className="text-xs text-navy-500 dark:text-navy-400">{label}</p>
            </div>
          ))}
        </section>
      )}

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Pokreni retenciju", script)}</h2>
        <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
          {display("Operacija je nepovratna i zahteva ponovnu potvrdu identiteta.", script)}
        </p>
        <div className="mt-4 max-w-xs">
          <label htmlFor="retentionDays" className="block text-sm font-medium">
            {display("Rok čuvanja posle arhiviranja (dani)", script)}
          </label>
          <input
            id="retentionDays"
            type="number"
            min={365}
            max={3650}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-navy-300 bg-white p-3 text-base dark:border-navy-600 dark:bg-navy-900"
          />
        </div>
        <Button className="mt-4" variant="danger" onClick={run} disabled={busy}>
          {busy ? display("Čekam potvrdu...", script) : display("Anonimizuj i očisti isteklo", script)}
        </Button>
      </section>
    </div>
  );
}
