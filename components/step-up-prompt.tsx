"use client";

import { useState } from "react";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { display, type Script } from "@/lib/translit";

/** Inline forma za ponovnu potvrdu identiteta. */
export function StepUpPrompt({
  script,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  script: Script;
  busy: boolean;
  error: string;
  onConfirm: (password: string, totp: string) => void;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");

  return (
    <div className="rounded-2xl border-2 border-gold-400 bg-gold-50 p-4 dark:bg-amber-950/40">
      <h3 className="font-bold">{display("Ponovna potvrda identiteta", script)}</h3>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        {display("Unesite lozinku ili jednokratni kod iz aplikacije. Potvrda važi 5 minuta.", script)}
      </p>
      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(password, totp);
        }}
      >
        <div>
          <Label htmlFor="step-password">{display("Lozinka", script)}</Label>
          <Input
            id="step-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="step-totp">{display("TOTP kod (opciono)", script)}</Label>
          <Input
            id="step-totp"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={totp}
            onChange={(e) => setTotp(e.target.value)}
          />
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{display(error, script)}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || (!password && !totp)}>
            {busy ? display("Potvrđujem...", script) : display("Potvrdi", script)}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            {display("Otkaži", script)}
          </Button>
        </div>
      </form>
    </div>
  );
}
