"use client";

import { apiFetch } from "@/lib/api-client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { display, type Script } from "@/lib/translit";
import { loginSchema } from "@/lib/login-schema";

export function LoginForm({ script, next }: { script: Script; next?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const parsed = loginSchema.safeParse({ email, password });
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
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) {
        const retryAfter = Number((data as { retryAfter?: number }).retryAfter ?? res.headers.get("Retry-After") ?? 0);
        const mins = Math.max(1, Math.ceil(retryAfter / 60));
        setError(display(`Previše pokušaja. Sačekaj ${mins} min pa pokušaj ponovo.`, script));
        return;
      }
      if (!res.ok) throw new Error((data as { error?: string }).error ?? display("Prijava nije uspela.", script));
      router.push((data as { mustChangePassword?: boolean }).mustChangePassword ? "/promena-lozinke" : (next ?? "/"));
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
      {error && <p role="alert" className="status-error">{error}</p>}
      <Button type="submit" className="w-full py-3" loading={loading} loadingText={display("Prijavljujem...", script)}>
        {display("Prijavi se", script)}
      </Button>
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
