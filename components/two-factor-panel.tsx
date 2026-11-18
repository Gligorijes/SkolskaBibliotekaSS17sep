"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { StepUpPrompt } from "@/components/step-up-prompt";
import { useStepUpRequest } from "@/lib/use-step-up";
import { display, type Script } from "@/lib/translit";

interface SetupData {
  otpauthUrl: string;
  qrDataUrl: string;
  backupCodes: string[];
}

export function TwoFactorPanel({ script, enabled }: { script: Script; enabled: boolean }) {
  const [isEnabled, setIsEnabled] = useState(enabled);
  const [setup, setSetup] = useState<SetupData | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const disableFlow = useStepUpRequest();

  async function start() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/2fa/setup", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setSetup(data as SetupData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/2fa/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setIsEnabled(true);
      setSetup(null);
      setMessage(display("Dvofaktorska autentikacija je uključena.", script));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally {
      setBusy(false);
    }
  }

  if (isEnabled) {
    return (
      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Dvofaktorska autentikacija", script)}</h2>
        <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-300">
          {display("Uključena – pri prijavi se traži jednokratni kod.", script)}
        </p>
        {disableFlow.challenge && (
          <div className="mt-3">
            <StepUpPrompt
              script={script}
              busy={disableFlow.busy}
              error={disableFlow.error}
              onConfirm={disableFlow.confirm}
              onCancel={disableFlow.cancel}
            />
          </div>
        )}
        {message && <p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}
        <Button
          className="mt-4"
          variant="danger"
          disabled={disableFlow.busy}
          onClick={() =>
            disableFlow.request(
              () => fetch("/api/auth/2fa/disable", { method: "POST" }),
              () => {
                setIsEnabled(false);
                setMessage(display("Dvofaktorska autentikacija je isključena.", script));
              },
            )
          }
        >
          {display("Isključi 2FA", script)}
        </Button>
      </section>
    );
  }

  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-lg font-bold">{display("Dvofaktorska autentikacija", script)}</h2>
      <p className="text-sm text-slate-500">
        {display("Obavezna za administratore i bibliotekare. Preporučena svim korisnicima.", script)}
      </p>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{display(error, script)}</p>}
      {setup && (
        <>
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qrDataUrl} alt="QR kod za podešavanje TOTP-a" className="h-40 w-40 rounded-xl" />
            <div className="min-w-0 text-xs">
              <p className="font-medium">{display("Skenirajte QR kod u aplikaciji za autentikaciju.", script)}</p>
              <code className="mt-2 block break-all rounded-lg bg-slate-100 p-2 dark:bg-slate-800">{setup.otpauthUrl}</code>
            </div>
          </div>
          <div>
            <p className="font-medium">{display("Sačuvajte rezervne kodove (svaki se može koristiti jednom):", script)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {setup.backupCodes.map((c) => (
                <code key={c} className="rounded-lg bg-gold-50 px-2 py-1 font-bold dark:bg-amber-950/50">{c}</code>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="totp-code">{display("Unesite kod iz aplikacije", script)}</Label>
            <Input
              id="totp-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <Button onClick={confirm} disabled={busy || code.length !== 6}>
            {busy ? display("Proveravam...", script) : display("Uključi 2FA", script)}
          </Button>
        </>
      )}
      {!setup && (
        <Button onClick={start} disabled={busy}>
          {busy ? display("Pripremam...", script) : display("Pokreni podešavanje", script)}
        </Button>
      )}
    </section>
  );
}
