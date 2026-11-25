"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { display, type Script } from "@/lib/translit";

export function ForgotPasswordForm({ script }: { script: Script }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setMessage(data.message ?? display("Link za oporavak je poslat.", script));
    } catch (e) {
      setError(e instanceof Error ? display(e.message, script) : display("Došlo je do greške.", script));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6" aria-busy={loading}>
      <Label htmlFor="email">{display("Školski email", script)}</Label>
      <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? display("Šaljem...", script) : display("Pošalji link", script)}
      </Button>
      {error && <p role="alert" className="status-error">{error}</p>}
      {message && <p role="status" className="status-ok">{message}</p>}
    </form>
  );
}

export function ResetPasswordForm({ script, token }: { script: Script; token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError(display("Lozinke se ne poklapaju.", script));
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, confirmPassword: confirm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      router.push("/prijava");
    } catch (e) {
      setError(e instanceof Error ? display(e.message, script) : display("Greška.", script));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6" aria-busy={loading}>
      <Label htmlFor="password">{display("Nova lozinka", script)}</Label>
      <Input id="password" type="password" autoComplete="new-password" required value={password}
        aria-describedby="password-hint" onChange={(e) => setPassword(e.target.value)} />
      <p id="password-hint" className="text-xs text-navy-500 dark:text-navy-400">{display("Minimum 10 znakova, bar jedno slovo i jedan broj.", script)}</p>
      <Label htmlFor="confirm">{display("Potvrdi lozinku", script)}</Label>
      <Input id="confirm" type="password" autoComplete="new-password" required value={confirm}
        aria-invalid={!!error} aria-describedby={error ? "confirm-error" : undefined}
        onChange={(e) => setConfirm(e.target.value)} />
      {error && <p id="confirm-error" role="alert" className="status-error">{error}</p>}
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? display("Čuvam...", script) : display("Sačuvaj lozinku", script)}
      </Button>
    </form>
  );
}

export function ChangePasswordForm({ script }: { script: Script }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [totp, setTotp] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (next !== confirm) {
      setError(display("Lozinke se ne poklapaju.", script));
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: current,
          newPassword: next,
          ...(totp.trim() ? { totp: totp.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setMessage(display("Lozinka je promenjena. Prijavi se ponovo.", script));
      setTimeout(() => router.push("/prijava"), 1500);
    } catch (e) {
      setError(e instanceof Error ? display(e.message, script) : display("Greška.", script));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6" aria-busy={loading}>
      <Label htmlFor="current">{display("Trenutna lozinka", script)}</Label>
      <Input id="current" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      <Label htmlFor="new">{display("Nova lozinka", script)}</Label>
      <Input id="new" type="password" autoComplete="new-password" required value={next}
        aria-describedby="new-hint" onChange={(e) => setNext(e.target.value)} />
      <p id="new-hint" className="text-xs text-navy-500 dark:text-navy-400">{display("Minimum 10 znakova, bar jedno slovo i jedan broj.", script)}</p>
      <Label htmlFor="confirm">{display("Potvrdi novu lozinku", script)}</Label>
      <Input id="confirm" type="password" autoComplete="new-password" required value={confirm}
        aria-invalid={!!error} aria-describedby={error ? "confirm-error" : undefined}
        onChange={(e) => setConfirm(e.target.value)} />
      <Label htmlFor="change-totp">{display("TOTP kod (obavezan ako je 2FA uključena)", script)}</Label>
      <Input id="change-totp" inputMode="numeric" autoComplete="one-time-code" value={totp}
        onChange={(e) => setTotp(e.target.value)} />
      {error && <p id="confirm-error" role="alert" className="status-error">{error}</p>}
      {message && <p role="status" className="status-ok">{message}</p>}
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? display("Čuvam...", script) : display("Promeni lozinku", script)}
      </Button>
    </form>
  );
}
