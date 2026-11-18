"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { display, type Script } from "@/lib/translit";

export function ForgotPasswordForm({ script }: { script: Script }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setMessage((await res.json()).message ?? "");
    } catch {
      setMessage(display("Došlo je do greške. Pokušaj ponovo.", script));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6">
      <Label htmlFor="email">{display("Školski email", script)}</Label>
      <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Button type="submit" className="w-full" disabled={loading}>{display("Pošalji link", script)}</Button>
      {message && <p role="status" className="text-sm text-emerald-600">{message}</p>}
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
    setLoading(true);
    setError("");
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
    <form onSubmit={submit} className="card space-y-4 p-6">
      <Label htmlFor="password">{display("Nova lozinka", script)}</Label>
      <Input id="password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <p className="text-xs text-slate-500">{display("Minimum 10 znakova, bar jedno slovo i jedan broj.", script)}</p>
      <Label htmlFor="confirm">{display("Potvrdi lozinku", script)}</Label>
      <Input id="confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Button type="submit" className="w-full" disabled={loading}>{display("Sačuvaj lozinku", script)}</Button>
    </form>
  );
}

export function ChangePasswordForm({ script }: { script: Script }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    if (next !== confirm) {
      setError(display("Lozinke se ne poklapaju.", script));
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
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
    <form onSubmit={submit} className="card space-y-4 p-6">
      <Label htmlFor="current">{display("Trenutna lozinka", script)}</Label>
      <Input id="current" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      <Label htmlFor="new">{display("Nova lozinka", script)}</Label>
      <Input id="new" type="password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
      <Label htmlFor="confirm">{display("Potvrdi novu lozinku", script)}</Label>
      <Input id="confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {message && <p role="status" className="text-sm text-emerald-600">{message}</p>}
      <Button type="submit" className="w-full" disabled={loading}>{display("Promeni lozinku", script)}</Button>
    </form>
  );
}
