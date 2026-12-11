"use client";

import { apiFetch } from "@/lib/api-client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui/button";
import { display, type Script } from "@/lib/translit";

/** Dugme za rezervaciju sa jasnim stanjima (loading/greška/uspeh). */
export function ReserveButton({ bookId, script, disabled }: { bookId: string; script: Script; disabled?: boolean }) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const router = useRouter();

  async function reserve() {
    setState("loading");
    try {
      const res = await apiFetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setMessage(display("Rezervacija je kreirana.", script));
      setState("done");
      router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? display(e.message, script) : display("Greška.", script));
      setState("error");
    }
  }

  return (
    <div>
      <Button
        onClick={reserve}
        disabled={disabled || state === "loading" || state === "done"}
        loading={state === "loading"}
        loadingText={display("Molimo sačekajte...", script)}
        className="w-full sm:w-auto"
      >
        {state === "done" ? "✓ " + display("Rezervisano", script) : display("Rezerviši", script)}
      </Button>
      {message && (
        <p role="status" className={`mt-2 text-sm ${state === "error" ? "text-red-600" : "text-emerald-600"}`}>
          {message}
        </p>
      )}
    </div>
  );
}
