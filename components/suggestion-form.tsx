"use client";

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
      const res = await fetch("/api/suggestions", {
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
      <div><Label htmlFor="s-title">{display("Naslov knjige", script)}</Label><Input id="s-title" required value={form.title} onChange={set("title")} /></div>
      <div><Label htmlFor="s-author">{display("Autor", script)}</Label><Input id="s-author" value={form.author} onChange={set("author")} /></div>
      <div><Label htmlFor="s-isbn">ISBN</Label><Input id="s-isbn" value={form.isbn} onChange={set("isbn")} /></div>
      <div><Label htmlFor="s-note">{display("Zašto želite ovu knjigu?", script)}</Label><textarea id="s-note" className="input min-h-24" value={form.note} onChange={set("note")} /></div>
      <Button type="submit" disabled={loading}>{display("Pošalji predlog", script)}</Button>
      {message && <p role="status" className={`text-sm ${error ? "text-red-600" : "text-emerald-600"}`}>{message}</p>}
    </form>
  );
}
