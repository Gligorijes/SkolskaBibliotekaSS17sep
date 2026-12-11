"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { StepUpPrompt } from "@/components/step-up-prompt";
import { useStepUpRequest } from "@/lib/use-step-up";
import { display, type Script } from "@/lib/translit";
import { useDeferredEffect } from "@/lib/use-deferred-effect";
import { formatDateTime } from "@/lib/dates";

type UserField = "firstName" | "lastName" | "email" | "memberNumber" | "role" | "grade" | "department" | "profile";

const FIELD_LABELS: Record<UserField, string> = {
  firstName: "Ime", lastName: "Prezime", email: "Email", memberNumber: "Članski broj",
  role: "Uloga", grade: "Razred", department: "Odeljenje", profile: "Profil",
};

interface Analysis {
  headers: Array<{ key: string; label: string }>;
  suggestedMapping: Record<string, UserField>;
  sampleRows: Array<Record<string, string>>;
}

interface Preview {
  total: number;
  valid: Array<{ firstName: string; lastName: string; email: string; role: string }>;
  errors: Array<{ row: number; message: string }>;
  sanitizedCount: number;
  existing: string[];
}

interface Batch {
  id: string;
  operation: string;
  fileName: string | null;
  count: number;
  createdAt: string;
  undoneAt: string | null;
}

export function UsersPanel({ script, canManageStaff }: { script: Script; canManageStaff: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [mapping, setMapping] = useState<Record<string, UserField>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [history, setHistory] = useState<Batch[]>([]);
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [invite, setInvite] = useState({
    email: "", firstName: "", lastName: "", role: "student", grade: "1", department: "", password: "",
  });
  const [createdCreds, setCreatedCreds] = useState<{ email: string; password: string | null; memberNumber: string } | null>(null);
  const [resetUserId, setResetUserId] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const { request, challenge, confirm, cancel, busy, error, setError } = useStepUpRequest();

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiFetch("/api/admin/users/import");
      if (res.ok) setHistory(((await res.json()) as { batches: Batch[] }).batches);
    } catch { /* istorija je neobavezna */ }
  }, []);
  useDeferredEffect(loadHistory);

  function buildForm(mode: string): FormData | null {
    if (!file) return null;
    const form = new FormData();
    form.set("file", file);
    form.set("mode", mode);
    const clean: Record<string, UserField> = {};
    for (const [k, v] of Object.entries(mapping)) if (v) clean[k] = v;
    form.set("mapping", JSON.stringify(clean));
    return form;
  }

  async function analyze() {
    const form = buildForm("analyze");
    if (!form) return;
    setLoading(true); setError(""); setPreview(null); setResult("");
    try {
      const res = await apiFetch("/api/admin/users/import", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setAnalysis(data as Analysis);
      setMapping((data as Analysis).suggestedMapping ?? {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally { setLoading(false); }
  }

  async function doPreview() {
    const form = buildForm("preview");
    if (!form) return;
    setLoading(true); setError(""); setResult("");
    try {
      const res = await apiFetch("/api/admin/users/import", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setPreview(data as Preview);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally { setLoading(false); }
  }

  function commit() {
    const form = buildForm("commit");
    if (!form) return;
    setError("");
    void request(
      () => apiFetch("/api/admin/users/import", { method: "POST", body: form }),
      (data) => {
        setResult(display(`Kreirano naloga: ${data.created}, preskočeno: ${data.skipped}. Pozivnice su poslate e-mailom.`, script));
        setPreview(null); setFile(null); setAnalysis(null); setMapping({});
        setError("");
        if (inputRef.current) inputRef.current.value = "";
        void loadHistory();
      },
    );
  }

  function undo(id: string) {
    setError("");
    void request(
      () => apiFetch(`/api/admin/users/import/${id}/undo`, { method: "POST" }),
      () => { setResult(display("Uvoz je poništen.", script)); void loadHistory(); },
    );
  }

  function sendInvite() {
    setError("");
    setCreatedCreds(null);
    void request(
      () => apiFetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: invite.email.trim() || null,
          firstName: invite.firstName,
          lastName: invite.lastName,
          role: invite.role,
          grade: invite.role === "student" ? Number(invite.grade) : null,
          department: invite.department || null,
          password: invite.password.trim() || null,
        }),
      }),
      (data) => {
        const d = data as { email?: string; memberNumber?: string };
        const pass = invite.password.trim() || null;
        setCreatedCreds({ email: String(d.email ?? ""), password: pass, memberNumber: String(d.memberNumber ?? "") });
        setResult(display("Nalog je kreiran.", script));
        setInvite({ email: "", firstName: "", lastName: "", role: "student", grade: "1", department: "", password: "" });
      },
    );
  }

  function doResetPassword() {
    if (!resetUserId.trim() || !resetPassword.trim()) { setError(display("Unesi ID korisnika i novu lozinku.", script)); return; }
    setError("");
    void request(
      () => apiFetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_password", userId: resetUserId.trim(), password: resetPassword }),
      }),
      () => { setResult(display("Lozinka je resetovana. Korisnik mora da je promeni na prvoj prijavi.", script)); setResetPassword(""); },
    );
  }

  const mappingValid =
    Object.values(mapping).includes("firstName") &&
    Object.values(mapping).includes("lastName") &&
    Object.values(mapping).includes("email");

  return (
    <div className="space-y-5">
      {challenge && (
        <StepUpPrompt script={script} busy={busy} error={error} onConfirm={confirm} onCancel={cancel} />
      )}
      {!challenge && error && <p role="alert" className="status-error">{display(error, script)}</p>}
      {result && <p role="status" className="status-ok">{result}</p>}

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Novi nalog (lokalni režim)", script)}</h2>
        <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
          {display("Bibliotekar kreira nalog. Email je opciono (za kasniji online prelaz). Ako postaviš privremenu lozinku, korisnik mora da je promeni na prvoj prijavi. Ako lozinku ne postaviš, nalog nema prijavu (evidencija se vodi preko bibliotekara).", script)}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="invite-first">{display("Ime", script)}</Label>
            <Input id="invite-first" value={invite.firstName} onChange={(e) => setInvite({ ...invite, firstName: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="invite-last">{display("Prezime", script)}</Label>
            <Input id="invite-last" value={invite.lastName} onChange={(e) => setInvite({ ...invite, lastName: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="invite-email">{display("Email (opciono)", script)}</Label>
            <Input id="invite-email" type="email" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} placeholder={display("prazno ako nema email", script)} />
          </div>
          <div>
            <Label htmlFor="invite-role">{display("Uloga", script)}</Label>
            <select
              id="invite-role"
              className="input w-full"
              value={invite.role}
              onChange={(e) => setInvite({ ...invite, role: e.target.value })}
            >
              <option value="student">{display("učenik", script)}</option>
              <option value="teacher">{display("nastavnik", script)}</option>
              {canManageStaff && <option value="librarian">{display("bibliotekar", script)}</option>}
            </select>
          </div>
          <div>
            <Label htmlFor="invite-pass">{display("Privremena lozinka (opciono)", script)}</Label>
            <Input id="invite-pass" type="text" value={invite.password} onChange={(e) => setInvite({ ...invite, password: e.target.value })} placeholder={display("ostavi prazno ako login nije potreban", script)} />
          </div>
          {invite.role === "student" && (
            <>
              <div>
                <Label htmlFor="invite-grade">{display("Razred", script)}</Label>
                <Input id="invite-grade" type="number" min={1} max={4} value={invite.grade} onChange={(e) => setInvite({ ...invite, grade: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="invite-dept">{display("Odeljenje", script)}</Label>
                <Input id="invite-dept" value={invite.department} onChange={(e) => setInvite({ ...invite, department: e.target.value })} />
              </div>
            </>
          )}
        </div>
        <Button className="mt-4" onClick={sendInvite} disabled={busy || !invite.firstName || !invite.lastName}>
          {busy ? display("Čuvam...", script) : display("Kreiraj nalog", script)}
        </Button>
        {createdCreds && (
          <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-700 dark:bg-amber-950/30">
            <p className="font-semibold text-amber-900 dark:text-amber-100">{display("Sačuvaj ove podatke (prikazuju se samo sada):", script)}</p>
            <p className="mt-1">{display("Email / nalog", script)}: <code className="font-mono">{createdCreds.email}</code></p>
            <p>{display("Članski broj", script)}: <code className="font-mono">{createdCreds.memberNumber || "—"}</code></p>
            <p>{display("Privremena lozinka", script)}: <code className="font-mono">{createdCreds.password ?? display("(nije postavljena — nalog bez prijave)", script)}</code></p>
            {createdCreds.password && <p className="mt-2 text-amber-800 dark:text-amber-200">{display("Korisnik mora da promeni lozinku na prvoj prijavi.", script)}</p>}
          </div>
        )}
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Ručno resetovanje lozinke", script)}</h2>
        <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
          {display("Ako korisnik zaboravi lozinku, postavi novu privremenu lozinku. Korisnik je mora promeniti na prvoj sledećoj prijavi. Sve aktivne sesije se poništavaju.", script)}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="reset-user">{display("ID korisnika", script)}</Label>
            <Input id="reset-user" value={resetUserId} onChange={(e) => setResetUserId(e.target.value)} placeholder={display("UUID korisnika iz liste/URL-a", script)} />
          </div>
          <div>
            <Label htmlFor="reset-pass">{display("Nova privremena lozinka", script)}</Label>
            <Input id="reset-pass" type="text" value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} />
          </div>
        </div>
        <Button className="mt-4" variant="outline" onClick={doResetPassword} disabled={busy || !resetUserId.trim() || !resetPassword.trim()}>
          {busy ? display("Čuvam...", script) : display("Resetuj lozinku", script)}
        </Button>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Uvoz korisnika iz CSV/XLSX", script)}</h2>
        <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
          {display("ANALIZA → PREGLED → POTVRDA. Postojeći nalozi se nikad ne ažuriraju.", script)}
        </p>
        <div className="mt-4">
          <label htmlFor="users-file" className="mb-1 block text-sm font-medium">{display("Izaberite fajl", script)}</label>
          <input
            ref={inputRef}
            id="users-file"
            type="file"
            accept=".csv,.xlsx,.xlsm,text/csv"
            className="input w-full"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null); setAnalysis(null); setMapping({}); setPreview(null); setResult("");
            }}
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" onClick={analyze} disabled={!file || loading || busy}>
            {loading ? display("Čitam...", script) : display("Učitaj kolone", script)}
          </Button>
          {analysis && (
            <Button variant="outline" onClick={doPreview} disabled={!mappingValid || loading || busy}>
              {display("Prikaži pregled", script)}
            </Button>
          )}
          {preview && (
            <Button onClick={commit} disabled={busy || preview.valid.length === 0}>
              {display("Potvrdi uvoz", script)}
            </Button>
          )}
        </div>
      </section>

      {analysis && (
        <section className="card p-5">
          <h2 className="text-lg font-bold">{display("Mapiranje kolona", script)}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {analysis.headers.map((h) => (
              <div key={h.key}>
                <label className="block text-xs text-navy-500 dark:text-navy-400" htmlFor={`map-${h.key}`}>{h.label}</label>
                <select
                  id={`map-${h.key}`}
                  className="input w-full"
                  value={mapping[h.key] ?? ""}
                  onChange={(e) => setMapping({ ...mapping, [h.key]: e.target.value as UserField })}
                >
                  <option value="">—</option>
                  {(Object.keys(FIELD_LABELS) as UserField[]).map((key) => (
                    <option key={key} value={key}>{display(FIELD_LABELS[key], script)}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </section>
      )}

      {preview && (
        <section className="card p-5">
          <h2 className="text-lg font-bold">{display("Pregled uvoza", script)}</h2>
          <p className="mt-1 text-sm">
            {display(`Redova: ${preview.total}, ispravno: ${preview.valid.length}, grešaka: ${preview.errors.length}, već postoji: ${preview.existing.length}.`, script)}
          </p>
          {preview.existing.length > 0 && (
            <p className="mt-2 text-xs text-navy-500 dark:text-navy-400">
              {display("Postojeći nalozi (uključujući administratore i bibliotekare) biće preskočeni.", script)}
            </p>
          )}
          {preview.errors.slice(0, 10).map((err) => (
            <p key={err.row} className="mt-1 text-xs status-error">{display(`Red ${err.row}: ${err.message}`, script)}</p>
          ))}
        </section>
      )}

      {history.length > 0 && (
        <section className="card p-5">
          <h2 className="text-lg font-bold">{display("Istorija uvoza korisnika", script)}</h2>
          <div className="mt-3 divide-y divide-navy-100 dark:divide-navy-800">
            {history.map((batch) => (
              <div key={batch.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <p className="font-medium">{batch.fileName ?? display("Pojedinačna pozivnica", script)}</p>
                  <p className="text-xs text-navy-500 dark:text-navy-400">
                    {formatDateTime(batch.createdAt)} · {batch.count} {display("naloga", script)}
                  </p>
                </div>
                {!batch.undoneAt && batch.count > 0 ? (
                  <Button variant="outline" onClick={() => undo(batch.id)} disabled={busy}>
                    {display("Poništi", script)}
                  </Button>
                ) : (
                  <span className="badge badge-neutral">{display("Poništeno", script)}</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
