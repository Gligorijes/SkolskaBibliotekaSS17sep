import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { and, count, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { loans, reservations, users, bookCopies, books, purchaseSuggestions, profileChangeRequests } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { display, type Script, resolveScript } from "@/lib/translit";
import { formatDate } from "@/lib/dates";
import { ActionTabs } from "@/components/action-tabs";
import { BookOpenCheck, Clock3, Package, ShieldAlert } from "lucide-react";

export const metadata = pageMetadata("Bibliotekar");

export const dynamic = "force-dynamic";

export default async function LibrarianPage() {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);
  let user;
  try {
    user = await requireAuth();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Prijavite se odgovarajućim nalogom.";
    return (
      <section className="card p-6">
        <h1 className="page-title">{display("Pristup bibliotečkom panelu", script)}</h1>
        <p className="mt-3 text-sm text-navy-600 dark:text-navy-300">{display(message, script)}</p>
        {message.includes("/dvofaktorska") ? (
          <a className="link-brand mt-3 inline-block text-sm" href="/dvofaktorska">
            {display("Otvori podešavanje 2FA", script)}
          </a>
        ) : null}
      </section>
    );
  }
  if (user.role !== "librarian" && user.role !== "admin") {
    return (
      <section className="card p-6">
        <h1 className="page-title">{display("Pristup je dozvoljen bibliotekaru i administratoru.", script)}</h1>
        <p className="mt-3 text-sm text-navy-600 dark:text-navy-300">{display("Prijavite se odgovarajućim nalogom.", script)}</p>
      </section>
    );
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [active, overdue, ready, copies, totalBooks, students, pendingChanges, todayReturns] = await Promise.all([
    db.select({ n: count() }).from(loans).where(isNull(loans.returnedAt)),
    db.select({ n: count() }).from(loans).where(and(isNull(loans.returnedAt), lt(loans.dueAt, now))),
    db.select({ n: count() }).from(reservations).where(eq(reservations.status, "ready")),
    db.select({ n: count() }).from(bookCopies),
    db.select({ n: count() }).from(books),
    db.select({ n: count() }).from(users).where(eq(users.role, "student")),
    db.select({ n: count() }).from(profileChangeRequests).where(eq(profileChangeRequests.status, "pending")),
    db.select({ n: count() }).from(loans).where(gte(loans.returnedAt, todayStart)),
  ]);
  const [latestLoans, latestSuggestions] = await Promise.all([
    db
      .select({
        id: loans.id,
        loanedAt: loans.loanedAt,
        dueAt: loans.dueAt,
        returnedAt: loans.returnedAt,
        title: books.title,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(loans)
      .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
      .innerJoin(books, eq(bookCopies.bookId, books.id))
      .innerJoin(users, eq(loans.userId, users.id))
      .orderBy(sql`${loans.loanedAt} desc`)
      .limit(6),
    db
      .select({
        id: purchaseSuggestions.id,
        title: purchaseSuggestions.title,
        author: purchaseSuggestions.author,
        status: purchaseSuggestions.status,
        requestedAt: purchaseSuggestions.createdAt,
        requesterFirst: users.firstName,
        requesterLast: users.lastName,
      })
      .from(purchaseSuggestions)
      .innerJoin(users, eq(purchaseSuggestions.userId, users.id))
      .orderBy(desc(purchaseSuggestions.createdAt))
      .limit(6),
  ]);
  const suggestionBadge: Record<string, string> = {
    pending: "badge-warn",
    approved: "badge-brand",
    rejected: "badge-danger",
    purchased: "badge-ok",
  };

  const statCards = [
    {
      label: display("Aktivne pozajmice", script),
      value: active[0]?.n ?? 0,
      icon: BookOpenCheck,
      tone: "text-brand-700 bg-brand-50 dark:text-brand-200 dark:bg-brand-900/40",
      href: "/bibliotekar/pozajmice",
    },
    {
      label: display("Kašnjenja", script),
      value: overdue[0]?.n ?? 0,
      icon: ShieldAlert,
      tone: "text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/40",
      href: "/bibliotekar/kasnjenja",
      warn: (overdue[0]?.n ?? 0) > 0,
    },
    {
      label: display("Spremne rezervacije", script),
      value: ready[0]?.n ?? 0,
      icon: Clock3,
      tone: "text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40",
      href: "/bibliotekar/rezervacije",
    },
    {
      label: display("Primeraka u fondu", script),
      value: copies[0]?.n ?? 0,
      icon: Package,
      tone: "text-navy-700 bg-navy-100 dark:text-navy-200 dark:bg-navy-800",
      href: "/bibliotekar/knjige",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">{display("Bibliotekarski rad", script)}</p>
        <h1 className="page-title mt-1">{display("Bibliotekar", script)}</h1>
        <p className="mt-1 text-sm text-navy-600 dark:text-navy-300">
          {display(`${totalBooks[0]?.n ?? 0} naslova · ${students[0]?.n ?? 0} učenika · ${todayReturns[0]?.n ?? 0} vraćanja danas`, script)}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          const isZero = (card.value ?? 0) === 0;
          return (
            <a key={card.label} href={card.href} className="stat-card transition hover:-translate-y-0.5 hover:shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="stat-label">{card.label}</p>
                  <p className={`stat-value ${card.warn ? "text-red-700 dark:text-red-300" : isZero ? "text-navy-400 dark:text-navy-500" : ""}`}>
                    {isZero ? "—" : card.value}
                  </p>
                </div>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${card.tone} ${isZero ? "opacity-50" : ""}`}>
                  <Icon size={19} aria-hidden />
                </span>
              </div>
              {isZero && (
                <p className="mt-2 text-xs text-navy-400 dark:text-navy-500">
                  {display("Nema podataka", script)}
                </p>
              )}
            </a>
          );
        })}
      </div>

      <ActionTabs script={script} />

      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-navy-100 px-5 py-4 dark:border-navy-800">
            <h2 className="font-semibold text-navy-900 dark:text-navy-100">{display("Poslednje pozajmice", script)}</h2>
            <a href="/bibliotekar/pozajmice" className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
              {display("Sve pozajmice", script)}
            </a>
          </div>
          <ul className="divide-y divide-navy-100 dark:divide-navy-800">
            {latestLoans.length === 0 ? (
              <li className="px-5 py-6 text-sm text-navy-500 dark:text-navy-400">{display("Još nema evidentiranih pozajmica.", script)}</li>
            ) : (
              latestLoans.map((row) => {
                const late = !row.returnedAt && new Date(row.dueAt) < now;
                return (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-navy-900 dark:text-navy-100">{row.title}</p>
                      <p className="text-navy-500 dark:text-navy-400">{row.firstName} {row.lastName} · {formatDate(row.loanedAt)}</p>
                    </div>
                    <span className={row.returnedAt ? "badge badge-ok" : late ? "badge badge-danger" : "badge badge-brand"}>
                      {row.returnedAt ? display("Vraćeno", script) : late ? display("Kasni", script) : display("Aktivno", script)}
                    </span>
                  </li>
                );
              })
            )}
          </ul>
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-navy-100 px-5 py-4 dark:border-navy-800">
            <h2 className="font-semibold text-navy-900 dark:text-navy-100">{display("Predlozi za nabavku", script)}</h2>
            <span className="text-xs text-navy-500 dark:text-navy-400">{display("poslednjih 6", script)}</span>
          </div>
          <ul className="divide-y divide-navy-100 dark:divide-navy-800">
            {latestSuggestions.length === 0 ? (
              <li className="px-5 py-6 text-sm text-navy-500 dark:text-navy-400">{display("Nema predloga.", script)}</li>
            ) : (
              latestSuggestions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-navy-900 dark:text-navy-100">{s.title}</p>
                    <p className="text-navy-500 dark:text-navy-400">{s.author ?? "—"} · {s.requesterFirst} {s.requesterLast}</p>
                  </div>
                  <span className={`badge ${suggestionBadge[s.status] ?? "badge-neutral"}`}>
                    {display(s.status === "pending" ? "Na čekanju" : s.status === "approved" ? "Odobreno" : s.status === "rejected" ? "Odbijeno" : "Nabavljeno", script)}
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: "/bibliotekar/knjige", label: display("Knjige i inventar", script) },
          { href: "/bibliotekar/korisnici", label: display("Korisnici", script) },
          { href: "/bibliotekar/zahtevi", label: display("Zahtevi za izmenu podataka", script), badge: Number(pendingChanges[0]?.n ?? 0) > 0 ? pendingChanges[0]?.n : undefined },
          { href: "/bibliotekar/kasnjenja", label: display("Pregled kašnjenja", script) },
        ].map((item) => (
          <a key={item.href} href={item.href} className="card card-hover group flex items-center justify-between gap-3 p-4 text-sm font-semibold text-navy-800 dark:text-navy-100">
            <span className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 truncate">{item.label}</span>
              {item.badge && <span className="badge badge-warn shrink-0">{item.badge}</span>}
            </span>
            <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy-100 text-xs text-navy-500 transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out-soft group-hover:translate-x-0.5 group-hover:bg-brand-700 group-hover:text-white dark:bg-navy-800 dark:text-navy-400">→</span>
          </a>
        ))}
      </div>

      <section className="card p-4 text-sm">
        <h2 className="font-semibold text-navy-900 dark:text-navy-100">{display("Bezbednost (lokalni režim)", script)}</h2>
        <p className="mt-1 text-navy-600 dark:text-navy-300">
          {display("2FA je trenutno isključena (nema nikakve veze sa prijavom ni izmenama). Kod za 2FA postoji u aplikaciji, ali je deaktiviran.", script)}
        </p>
      </section>
    </div>
  );
}
