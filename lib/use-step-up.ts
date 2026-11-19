"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Izvršava zahtev koji može zatražiti step-up potvrdu. Ako server vrati
 * 403 + stepUpRequired, korisnik dobija inline formu za lozinku/TOTP,
 * nakon čega se originalni zahtev automatski ponavlja.
 */
export function useStepUpRequest() {
  const pending = useRef<(() => Promise<void>) | null>(null);
  const [challenge, setChallenge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const request = useCallback(
    async (fn: () => Promise<Response>, onSuccess?: (data: Record<string, unknown>) => void) => {
      // Imenovana funkcija omogućava da se isti zahtev ponovi posle step-up
      // potvrde bez samoreferenciranja `request` callback-a.
      async function run(): Promise<void> {
        setBusy(true);
        setError("");
        try {
          const res = await fn();
          if (res.status === 403) {
            const body = await res.clone().json().catch(() => null);
            if (body?.stepUpRequired) {
              pending.current = run;
              setChallenge(true);
              return;
            }
          }
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            setError(String(data.error ?? "Došlo je do greške."));
          } else {
            setChallenge(false);
            onSuccess?.(data);
          }
        } catch {
          setError("Došlo je do greške. Pokušaj ponovo.");
        } finally {
          setBusy(false);
        }
      }

      await run();
    },
    [],
  );

  const confirm = useCallback(async (password: string, totp: string) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/step-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: password || undefined, totp: totp || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(String(data.error ?? "Potvrda nije uspela."));
        return;
      }
      setChallenge(false);
      const action = pending.current;
      pending.current = null;
      if (action) await action();
    } catch {
      setError("Došlo je do greške. Pokušaj ponovo.");
    } finally {
      setBusy(false);
    }
  }, []);

  const cancel = useCallback(() => {
    pending.current = null;
    setChallenge(false);
    setError("");
  }, []);

  return { request, challenge, confirm, cancel, busy, error, setError };
}
