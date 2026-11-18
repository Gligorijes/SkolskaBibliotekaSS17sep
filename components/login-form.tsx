"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { display, type Script } from "@/lib/translit";
import { loginSchema } from "@/lib/login-schema";

export function LoginForm({ script, next, googleEnabled = false }: { script: Script; next?: string; googleEnabled?: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const parsed = loginSchema.safeParse({ email, password, ...(needsTotp ? { totp } : {}) });
    if (!parsed.success) {
      const issues: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!issues[key]) issues[key] = issue.message;
      }
      setFieldErrors(issues);
      return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (data.twoFactorRequired) {
        setNeedsTotp(true);
        return;
      }
      if (!res.ok) throw new Error(data.error ?? display("Prijava nije uspela.", script));
      router.push(data.mustChangePassword ? "/promena-lozinke" : (next ?? "/"));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? display(e.message, script) : display("Greška.", script));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" aria-busy={loading}>
      <div>
        <Label htmlFor="email">{display("Email", script)}</Label>
        <Input id="email" type="email" autoComplete="username" required value={email}
          aria-invalid={!!fieldErrors.email} aria-describedby={fieldErrors.email ? "email-error" : undefined}
          onChange={(e) => setEmail(e.target.value)} />
        {fieldErrors.email && <p id="email-error" role="alert" className="mt-1 text-xs text-red-700 dark:text-red-300">{display(fieldErrors.email, script)}</p>}
      </div>
      <div>
        <Label htmlFor="password">{display("Lozinka", script)}</Label>
        <Input id="password" type="password" autoComplete="current-password" required value={password}
          aria-invalid={!!fieldErrors.password} aria-describedby={fieldErrors.password ? "password-error" : undefined}
          onChange={(e) => setPassword(e.target.value)} />
        {fieldErrors.password && <p id="password-error" role="alert" className="mt-1 text-xs text-red-700 dark:text-red-300">{display(fieldErrors.password, script)}</p>}
      </div>
      {needsTotp && (
        <div className="animate-fade-up">
          <Label htmlFor="totp">{display("Kod iz aplikacije (ili rezervni kod)", script)}</Label>
          <Input id="totp" inputMode="numeric" autoComplete="one-time-code" value={totp}
            aria-invalid={!!fieldErrors.totp} aria-describedby={fieldErrors.totp ? "totp-error" : undefined}
            onChange={(e) => setTotp(e.target.value)} required />
          {fieldErrors.totp && <p id="totp-error" role="alert" className="mt-1 text-xs text-red-700 dark:text-red-300">{display(fieldErrors.totp, script)}</p>}
        </div>
      )}
      {error && <p role="alert" className="status-error animate-fade-up">{error}</p>}
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? display("Prijavljujem...", script) : display("Prijavi se", script)}
      </Button>
      {googleEnabled && (
        <>
          <div className="flex items-center gap-3 text-xs font-medium text-navy-400 dark:text-navy-500">
            <span className="h-px flex-1 bg-navy-100 dark:bg-navy-800" />
            {display("ili", script)}
            <span className="h-px flex-1 bg-navy-100 dark:bg-navy-800" />
          </div>
          <a href="/api/auth/google" className="btn btn-outline w-full">
            {display("Prijava školskim Google nalogom", script)}
          </a>
        </>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link href="/zaboravljena-lozinka" className="link-brand">
          {display("Zaboravljena lozinka", script)}
        </Link>
        <Link href="/politika-privatnosti" className="text-navy-500 transition hover:text-navy-800 dark:text-navy-400 dark:hover:text-navy-200">
          {display("Politika privatnosti", script)}
        </Link>
      </div>
    </form>
  );
}
