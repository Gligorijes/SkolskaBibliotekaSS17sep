"use client";

import { apiFetch } from "@/lib/api-client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui/button";
import { display, type Script } from "@/lib/translit";
import { formatDate } from "@/lib/dates";

export function RenewButton({ loanId, script }: { loanId: string; script: Script }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const router = useRouter();

  async function renew() {
    setLoading(true);
    setError(false);
    try {
      const res = await apiFetch(`/api/loans/${loanId}/renew`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setMessage(`${display("Novi rok", script)}: ${formatDate(data.dueAt)}`);
      router.refresh();
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? display(e.message, script) : display("Greška.", script));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="outline" size="sm" onClick={renew} disabled={loading}>
        {loading ? "..." : display("Produži", script)}
      </Button>
      {message && <span role={error ? "alert" : "status"} className={`text-xs ${error ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`}>{message}</span>}
    </div>
  );
}
