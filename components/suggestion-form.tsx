"use client";

import { apiFetch } from "@/lib/api-client";
import { useState } from "react";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { display, type Script } from "@/lib/translit";

export function SuggestionForm({ script }: { script: Script }) {
  const [form, setForm] = useState({ title: "", author: "", isbn: "", note: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(false);
    try {
      const res = await apiFetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setMessage(display("Hvala! Predlog je zabeležen.", script));
      setForm({ title: "", author: "", isbn: "", note: "" });
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? display(e.message, script) : display("Greška.", script));
    } finally {
      setLoading(false);
    }
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <div><Label htmlFor="s-title">{display("Naslov knjige", script)}</Label><Input id="s-title" required maxLength={400} value={form.title} onChange={set("title")} /></div>
      <div><Label htmlFor="s-author">{display("Autor", script)}</Label><Input id="s-author" maxLength={200} value={form.author} onChange={set("author")} /></div>
      <div><Label htmlFor="s-isbn">ISBN</Label><Input id="s-isbn" maxLength={32} value={form.isbn} onChange={set("isbn")} /></div>
      <div>
        <Label htmlFor="s-note">{display("Zašto želite ovu knjigu?", script)}</Label>
        <textarea id="s-note" className="input min-h-24" maxLength={2000} aria-describedby="s-note-count" value={form.note} onChange={set("note")} />
        <p id="s-note-count" className="mt-1 text-right text-xs text-navy-500 dark:text-navy-400">{form.note.length}/2000</p>
      </div>
      <Button type="submit" disabled={loading}>
        {loading ? display("Šaljem...", script) : display("Pošalji predlog", script)}
      </Button>
      {message && <p role={error ? "alert" : "status"} className={error ? "status-error" : "status-ok"}>{message}</p>}
    </form>
  );
}
