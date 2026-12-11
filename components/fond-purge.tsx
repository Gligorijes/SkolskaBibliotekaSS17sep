"use client";

import { apiFetch } from "@/lib/api-client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { StepUpPrompt } from "@/components/step-up-prompt";
import { useStepUpRequest } from "@/lib/use-step-up";
import { display, toLatin, type Script } from "@/lib/translit";

const CONFIRM = "OBRIŠI SVE";

/** Administrator i bibliotekar mogu isprazniti ceo fond uz step-up i kucanu potvrdu. */
export function FondPurge({ script, bookCount }: { script: Script; bookCount: number }) {
  const { request, challenge, confirm, cancel, busy, error } = useStepUpRequest();
  const [expanded, setExpanded] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [localError, setLocalError] = useState("");
  const [message, setMessage] = useState("");

  function run() {
    // Normalizuj samo na latinicu (ćirilica ulaz radi isto), BEZ .toUpperCase():
    // potvrda najopasnije radnje mora biti tačno „OBRIŠI SVE" — mala slova ne prolaze.
    const normalized = toLatin(confirmation.trim());
    if (normalized !== CONFIRM) {
      setLocalError(display(`Ukucaj tačno: ${display(CONFIRM, script)}`, script));
      return;
    }
    setLocalError("");
    setMessage("");
    // Pošalji normalizovanu (latinicu) na server, jer schema očekuje "OBRIŠI SVE"
    void request(
      () =>
        apiFetch("/api/admin/fond/purge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmation: normalized }),
        }),
      (data) => {
        setMessage(
          display(
            `Fond je ispražnjen: ${String(data.books ?? 0)} knjiga, ${String(data.copies ?? 0)} primeraka, ${String(data.loans ?? 0)} pozajmica.`,
            script,
          ),
        );
        setExpanded(false);
        setConfirmation("");
        window.location.reload();
      },
    );
  }

  if (bookCount === 0) return null;

  return (
    <section className="card border-red-200 p-5 dark:border-red-900/60">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-red-700 dark:text-red-300">
            {display("Pražnjenje celog fonda", script)}
          </h2>
          <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
            {display("Trenutno u fondu", script)}: {bookCount}. {display("Brišu se knjige, primerci, pozajmice, rezervacije, lektira i tagovi. Korisnici i audit ostaju.", script)}
          </p>
        </div>
        <Button type="button" variant="danger" onClick={() => setExpanded((v) => !v)}>
          {display(expanded ? "Zatvori" : "Isprazni fond", script)}
        </Button>
      </div>

      {message && <p role="status" className="status-ok mt-3">{message}</p>}
      {challenge && (
        <div className="mt-4">
          <StepUpPrompt script={script} busy={busy} error={error} onConfirm={confirm} onCancel={cancel} />
        </div>
      )}
      {!challenge && error && <p role="alert" className="status-error mt-3">{display(error, script)}</p>}

      {expanded && !challenge && (
        <div className="mt-4 space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900/60 dark:bg-red-950/30">
          <p className="text-sm font-semibold text-red-800 dark:text-red-200">
            {display("Ovo je nepovratno. Potvrdite kucanjem teksta ispod.", script)}
          </p>
          <div className="max-w-sm">
            <Label htmlFor="fond-confirm">{display(`Kucajte: ${CONFIRM}`, script)}</Label>
            <Input
              id="fond-confirm"
              value={confirmation}
              maxLength={32}
              onChange={(e) => setConfirmation(e.target.value)}
              autoComplete="off"
            />
          </div>
          {localError && <p role="alert" className="status-error">{localError}</p>}
          <Button
            type="button"
            variant="danger"
            onClick={run}
            disabled={busy || toLatin(confirmation.trim()) !== CONFIRM}
          >
            {busy ? display("Brišem...", script) : display("Trajno obriši sve", script)}
          </Button>
        </div>
      )}
    </section>
  );
}
