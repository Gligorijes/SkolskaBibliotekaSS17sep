"use client";

import { apiFetch } from "@/lib/api-client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { display, type Script } from "@/lib/translit";

/** Kompaktno razduženje direktno iz tabele kašnjenja (bez kamere). */
export function ReturnByBarcodeButton({ barcode, script }: { barcode: string; script: Script }) {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function ret() {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch("/api/loans/return", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barcode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setDone(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? display(e.message, script) : display("Greška.", script));
    } finally {
      setLoading(false);
    }
  }

  if (done) return <span className="text-xs text-emerald-700 dark:text-emerald-300">{display("Vraćeno", script)}</span>;

  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="outline" size="sm" onClick={ret} disabled={loading || !barcode}>
        {loading ? display("Vraćam...", script) : display("Razduži", script)}
      </Button>
      {error && <span role="alert" className="text-xs text-red-700 dark:text-red-300">{error}</span>}
    </div>
  );
}
