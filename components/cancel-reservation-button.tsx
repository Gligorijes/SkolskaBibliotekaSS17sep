"use client";

import { apiFetch } from "@/lib/api-client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui/button";
import { display, type Script } from "@/lib/translit";

/** Dvoklik potvrda umesto blokirajućeg window.confirm. */
export function CancelReservationButton({ id, script }: { id: string; script: Script }) {
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function cancel() {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch(`/api/reservations/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Greška.");
      }
      setConfirming(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? display(e.message, script) : display("Greška.", script));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" disabled={loading}
          onClick={() => (confirming ? void cancel() : setConfirming(true))}>
          {loading ? display("Otkazujem...", script)
            : confirming ? display("Sigurno? Da", script)
            : display("Otkaži", script)}
        </Button>
        {confirming && !loading && (
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
            {display("Ne", script)}
          </Button>
        )}
      </div>
      {error && <span role="alert" className="text-xs text-red-700 dark:text-red-300">{error}</span>}
    </div>
  );
}
