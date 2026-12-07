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
  const [message, setMessage] = useState("");
  // Enrollment i potvrda koriste različite, imenovane step-up operacije;
  // isključivanje 2FA ostaje poseban tok sa svojom potvrdom.
  const setupFlow = useStepUpRequest();
  const disableFlow = useStepUpRequest();

  function start() {
    void setupFlow.request(
      () => fetch("/api/auth/2fa/setup", { method: "POST" }),
      (data) => {
        setSetup(data as unknown as SetupData);
        setMessage("");
      },
      "2fa.setup",
    );
  }

  function confirm() {
    void setupFlow.request(
      () =>
        fetch("/api/auth/2fa/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        }),
      () => {
        setIsEnabled(true);
        setSetup(null);
        setCode("");
        setMessage(
          display(
            "Dvofaktorska autentikacija je uključena. Prijavite se ponovo lozinkom i TOTP kodom.",
            script,
          ),
        );
      },
      "2fa.confirm",
    );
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
        {disableFlow.error && (
          <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
            {display(disableFlow.error, script)}
          </p>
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
              "2fa.disable",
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
      <p className="text-sm text-navy-500 dark:text-navy-400">
        {display("Obavezna za administratore i bibliotekare. Preporučena svim korisnicima.", script)}
      </p>
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100">
        <p className="font-semibold">{display("Važno (lokalni/javni režim)", script)}</p>
        <p className="mt-1">{display("Kada je ALLOW_STAFF_WITHOUT_2FA=false (javni/online režim), admin/bibliotekar bez uključene 2FA biće blokiran pri prijavi.", script)}</p>
        <p className="mt-2 font-medium">{display("Oporavak ako se nalog zaključa:", script)}</p>
        <ol className="mt-1 list-decimal pl-5 space-y-1">
          <li>{display("U .env.local postavi ALLOW_STAFF_WITHOUT_2FA=1 (samo lokalno, direktan pristup).", script)}</li>
          <li>{display("Restartuj aplikaciju.", script)}</li>
          <li>{display("Prijavi se i uključi 2FA ovde na /dvofaktorska.", script)}</li>
          <li>{display("Vrati ALLOW_STAFF_WITHOUT_2FA=0 i ponovo restartuj aplikaciju.", script)}</li>
        </ol>
        <p className="mt-2 text-xs">{display("Tehnički: enforcement je u lib/auth.ts (requireAuth). Na Vercel/javnom okruženju ne ostavljati bypass uključen.", script)}</p>
      </div>
      {setupFlow.challenge && (
        <StepUpPrompt
          script={script}
          busy={setupFlow.busy}
          error={setupFlow.error}
          onConfirm={setupFlow.confirm}
          onCancel={setupFlow.cancel}
        />
      )}
      {setupFlow.error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {display(setupFlow.error, script)}
        </p>
      )}
      {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
      {setup && (
        <>
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qrDataUrl} alt="" className="h-40 w-40 rounded-xl" />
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
          <Button onClick={confirm} disabled={setupFlow.busy || code.length !== 6}>
            {setupFlow.busy ? display("Proveravam...", script) : display("Uključi 2FA", script)}
          </Button>
        </>
      )}
      {!setup && (
        <Button onClick={start} disabled={setupFlow.busy}>
          {setupFlow.busy ? display("Pripremam...", script) : display("Pokreni podešavanje", script)}
        </Button>
      )}
    </section>
  );
}
