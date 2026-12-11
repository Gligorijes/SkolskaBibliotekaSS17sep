"use client";

import { apiFetch } from "@/lib/api-client";
import { useState } from "react";
import { Check, Clock3, ShieldCheck, X } from "lucide-react";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { display, type Script } from "@/lib/translit";
import { statusLabel } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import {
  fieldLabel,
  formatValue,
  parseChanges,
  profileFields,
  type ProfileValue,
} from "@/lib/profile-change";

type RequestItem = {
  id: string;
  status: "pending" | "approved" | "rejected";
  changes: unknown;
  note: string | null;
  decisionNote: string | null;
  createdAt: string;
  decidedAt: string | null;
};

type Initial = {
  firstName: string;
  lastName: string;
  grade: number | null;
  department: string | null;
};

const statusStyles: Record<RequestItem["status"], string> = {
  pending: "badge-warn",
  approved: "badge-ok",
  rejected: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
};

/** Korisnik šalje zahtev; izmenu primenjuje tek bibliotekar po odobrenju. */
export function ProfileChangeForm({
  script,
  initial,
  requests,
  email,
  memberNumber,
}: {
  script: Script;
  initial: Initial;
  requests: RequestItem[];
  email: string;
  memberNumber: string;
}) {
  const [firstName, setFirstName] = useState(initial.firstName);
  const [lastName, setLastName] = useState(initial.lastName);
  const [grade, setGrade] = useState(initial.grade === null ? "" : String(initial.grade));
  const [department, setDepartment] = useState(initial.department ?? "");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/profile/change-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          grade: grade === "" ? null : Number(grade),
          department: department.trim() || null,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? display(err.message, script) : display("Greška.", script));
      setLoading(false);
    }
  }

  const changed = profileFields.some((field) => {
    const current = initial[field];
    const value: ProfileValue = field === "grade"
      ? (grade === "" ? null : Number(grade))
      : field === "department" ? (department.trim() || null) : field === "firstName" ? firstName : lastName;
    return value !== current;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="izmena-podataka" className="section-title flex items-center gap-2">
            <ShieldCheck size={18} className="text-brand-600 dark:text-brand-400" aria-hidden />
            {display("Promena ličnih podataka", script)}
          </h2>
          <p className="section-intro">
            {display("Pošaljite zahtev za izmenu imena, prezimena, razreda ili odeljenja. Izmena stupa na snagu tek kada je bibliotekar odobri.", script)}
          </p>
        </div>
        {changed && (
          <span className="badge badge-brand">
            <Clock3 size={12} aria-hidden /> {display("Nesačuvane izmene", script)}
          </span>
        )}
      </div>

      <div className="surface flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-xs text-navy-500 dark:text-navy-400">
        <span>{display("Email", script)}: <strong className="font-semibold text-navy-700 dark:text-navy-200">{email}</strong></span>
        <span>{display("Članski broj", script)}: <strong className="font-semibold text-navy-700 dark:text-navy-200">{memberNumber}</strong></span>
        <span>{display("Ova polja menja škola.", script)}</span>
      </div>

      <form data-testid="profile-change-form" onSubmit={submit} className="space-y-4" aria-busy={loading}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="izmena-ime">{display("Ime", script)}</Label>
            <Input id="izmena-ime" value={firstName} maxLength={100} required onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="izmena-prezime">{display("Prezime", script)}</Label>
            <Input id="izmena-prezime" value={lastName} maxLength={100} required onChange={(e) => setLastName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="izmena-razred">{display("Razred", script)}</Label>
            <select id="izmena-razred" className="input" value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value="">{display("Bez razreda", script)}</option>
              {[1, 2, 3, 4].map((g) => <option key={g} value={g}>{g}. {display("razred", script)}</option>)}
            </select>
          </div>
          <div>
            <Label htmlFor="izmena-odeljenje">{display("Odeljenje", script)}</Label>
            <Input id="izmena-odeljenje" value={department} maxLength={40} onChange={(e) => setDepartment(e.target.value)} />
          </div>
        </div>
        <div>
          <Label htmlFor="izmena-napomena">{display("Obrazloženje za bibliotekara (opciono)", script)}</Label>
          <textarea
            id="izmena-napomena"
            className="input min-h-24"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={display("Npr. greška u unosu pri upisu u školu.", script)}
          />
        </div>

        {error && <p role="alert" className="status-error">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="field-hint max-w-md">
            {display("Zahtev se upisuje u evidenciju. Dok čeka odobrenje, vaši podaci ostaju nepromenjeni.", script)}
          </p>
          <Button type="submit" disabled={loading || !changed}>
            {loading ? display("Šaljem zahtev...", script) : display("Pošalji zahtev za izmenu", script)}
          </Button>
        </div>
      </form>

      {requests.length > 0 && (
        <div className="space-y-3 border-t border-navy-100 pt-5 dark:border-navy-800">
          <h3 className="text-sm font-semibold text-navy-800 dark:text-navy-100">
            {display("Moji zahtevi", script)}
          </h3>
          <ul className="space-y-2">
            {requests.map((item) => {
              const changes = parseChanges(item.changes) ?? {};
              const Icon = item.status === "approved" ? Check : item.status === "rejected" ? X : Clock3;
              return (
                <li key={item.id} className="surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-navy-500 dark:text-navy-400">{formatDate(item.createdAt)}</span>
                    <span className={`badge ${statusStyles[item.status]}`}>
                      <Icon size={12} aria-hidden /> {statusLabel(item.status, script)}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1 text-sm">
                    {profileFields
                      .filter((field) => changes[field] !== undefined)
                      .map((field) => (
                        <li key={field} className="flex flex-wrap gap-1.5">
                          <span className="text-navy-500 dark:text-navy-400">{fieldLabel(field, script)}:</span>
                          <span className="font-medium text-navy-900 dark:text-navy-50">
                            {formatValue(field, changes[field] as ProfileValue, script)}
                          </span>
                        </li>
                      ))}
                  </ul>
                  {item.note && <p className="mt-2 text-sm text-navy-600 dark:text-navy-300">„{display(item.note, script)}“</p>}
                  {item.decisionNote && (
                    <p className="mt-2 text-xs text-navy-500 dark:text-navy-400">
                      {display("Napomena bibliotekara", script)}: {display(item.decisionNote, script)}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
