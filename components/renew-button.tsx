"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui/button";
import { display, type Script } from "@/lib/translit";

export function RenewButton({ loanId, script }: { loanId: string; script: Script }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const router = useRouter();

  async function renew() {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(`/api/loans/${loanId}/renew`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setMessage(`${display("Novi rok", script)}: ${new Date(data.dueAt).toLocaleDateString("sr-RS")}`);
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
      {message && <span role="status" className={`text-xs ${error ? "text-red-600" : "text-emerald-600"}`}>{message}</span>}
    </div>
  );
}
