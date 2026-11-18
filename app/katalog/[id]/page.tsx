import { cookies } from "next/headers";
import Link from "next/link";
import { ChevronRight, Layers } from "lucide-react";
import { and, count, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies } from "@/db/schema";
import { display, type Script } from "@/lib/translit";
import { t } from "@/lib/i18n";
import { ReserveButton } from "@/components/reserve-button";
import { BookCover } from "@/components/book-cover";
import { BookCard } from "@/components/book-card";
import { EmptyState } from "@/components/empty-state";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const statusLabels: Record<string, string> = {
  available: "Dostupan",
  loaned: "Pozajmljen",
  reserved: "Rezervisan",
  repair: "U popravci",
  lost: "Izgubljen",
  discarded: "Otpisan",
};

const statusTone: Record<string, string> = {
  available: "badge-ok",
  loaned: "badge-brand",
  reserved: "badge-warn",
  repair: "badge-warn",
  lost: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  discarded: "badge-neutral",
};

async function countsFor(ids: string[]) {
  if (!ids.length) return { available: new Map<string, number>(), total: new Map<string, number>() };
  const rows = await db
    .select({ bookId: bookCopies.bookId, status: bookCopies.status, n: count() })
    .from(bookCopies)
    .where(inArray(bookCopies.bookId, ids))
    .groupBy(bookCopies.bookId, bookCopies.status);
  const available = new Map<string, number>();
  const total = new Map<string, number>();
  for (const row of rows) {
    total.set(row.bookId, (total.get(row.bookId) ?? 0) + Number(row.n));
    if (row.status === "available") available.set(row.bookId, Number(row.n));
  }
  return { available, total };
}

export default async function BookDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();

  const [book] = await db.select().from(books).where(eq(books.id, id)).limit(1);
  if (!book) {
    return (
      <EmptyState
        title={display("Knjiga nije pronađena.", script)}
        description={display("Možda je otpisana ili je link pogrešan.", script)}
        actionHref="/katalog"
        actionLabel={t("catalog", script)}
      />
    );
  }

  const copies = await db.select().from(bookCopies).where(eq(bookCopies.bookId, id));
  const authors: string[] = JSON.parse(book.authors || "[]");
  const tags: string[] = JSON.parse(book.tags || "[]");
  const availableCount = copies.filter((c) => c.status === "available").length;
  const hasAvailable = availableCount > 0;

  // Prvo ista oblast; ako je nema dovoljno, isti jezik — da sekcija nikad ne bude prazna.
  const notDiscarded = and(isNull(books.discardedAt), ne(books.id, id));
  let similar = book.category
    ? await db
        .select()
        .from(books)
        .where(and(notDiscarded, eq(books.category, book.category)))
        .orderBy(desc(books.createdAt))
        .limit(4)
    : [];
  const sameCategory = similar.length > 0;
  if (!sameCategory) {
    similar = await db
      .select()
      .from(books)
      .where(book.language ? and(notDiscarded, eq(books.language, book.language)) : notDiscarded)
      .orderBy(desc(books.createdAt))
      .limit(4);
  }
  const similarCounts = await countsFor(similar.map((b) => b.id));

  const cta = user ? (
    <ReserveButton bookId={book.id} script={script} disabled={hasAvailable} />
  ) : (
    <Link href="/prijava" className="btn btn-primary w-full sm:w-auto">
      {display("Prijavi se da rezervišeš", script)}
    </Link>
  );

  return (
    <div className="space-y-10 pb-24 md:pb-4">
      <nav aria-label={display("Putanja", script)} className="flex flex-wrap items-center gap-1 text-xs text-navy-500 dark:text-navy-400">
        <Link href="/" className="transition hover:text-brand-700 dark:hover:text-brand-300">
          {t("home", script)}
        </Link>
        <ChevronRight size={12} aria-hidden />
        <Link href="/katalog" className="transition hover:text-brand-700 dark:hover:text-brand-300">
          {t("catalog", script)}
        </Link>
        <ChevronRight size={12} aria-hidden />
        <span aria-current="page" className="max-w-[60vw] truncate font-medium text-navy-700 dark:text-navy-200">
          {display(book.title, script)}
        </span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="animate-scale-in relative mx-auto aspect-[2/3] w-44 overflow-hidden rounded-2xl bg-gradient-to-br from-navy-100 to-navy-200 shadow-lift ring-1 ring-black/5 dark:from-navy-800 dark:to-navy-900 lg:mx-0 lg:w-full">
            <BookCover book={book} script={script} size="lg" sizes="260px" priority />
          </div>

          <div className="mt-4 hidden rounded-2xl border border-navy-100 bg-white p-4 shadow-soft dark:border-navy-800 dark:bg-navy-900 lg:block">
            <div className="flex items-center justify-between gap-2">
              <span className={cn("badge", hasAvailable ? "badge-ok" : "badge-warn")}>
                <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", hasAvailable ? "bg-emerald-500" : "bg-gold-500")} />
                {hasAvailable ? t("available", script) : t("unavailable", script)}
              </span>
              <span className="text-xs font-semibold text-navy-500 dark:text-navy-400">
                {availableCount} / {copies.length}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-navy-500 dark:text-navy-400">
              {hasAvailable
                ? display("Knjiga je na polici – zatražite je kod bibliotekara.", script)
                : display("Svi primerci su trenutno zauzeti. Rezervišite i javićemo vam kada se oslobodi.", script)}
            </p>
            <div className="mt-3">{cta}</div>
          </div>
        </div>

        <div className="stagger min-w-0">
          {book.category && <p className="eyebrow">{display(book.category, script)}</p>}
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-4xl">{display(book.title, script)}</h1>
          {book.subtitle && <p className="mt-1.5 text-base text-navy-500 dark:text-navy-400 sm:text-lg">{display(book.subtitle, script)}</p>}
          <p className="mt-2 font-medium text-brand-700 dark:text-brand-300">{display(authors.join(", "), script)}</p>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className={cn("badge", hasAvailable ? "badge-ok" : "badge-warn")}>
              <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", hasAvailable ? "bg-emerald-500" : "bg-gold-500")} />
              {hasAvailable ? `${t("available", script)} (${availableCount})` : t("unavailable", script)}
            </span>
            <span className="badge badge-neutral">
              <Layers size={11} aria-hidden /> {copies.length} {display(copies.length === 1 ? "primerak" : "primeraka", script)}
            </span>
            {book.language && <span className="badge badge-neutral">{display(book.language, script)}</span>}
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            {[
              [t("publisher", script), book.publisher],
              [t("year", script), book.publishYear?.toString()],
              ["ISBN", book.isbn],
              ["UDK / " + display("signatura", script), book.udk],
              [t("language", script), book.language],
              [t("pages", script), book.pages?.toString()],
            ].map(([label, value]) => value && (
              <div key={label} className="rounded-xl border border-navy-100 bg-white p-3 shadow-soft dark:border-navy-800 dark:bg-navy-900">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-navy-500 dark:text-navy-400">{label}</dt>
                <dd className="mt-0.5 font-semibold text-navy-900 dark:text-navy-100">{display(value, script)}</dd>
              </div>
            ))}
          </dl>

          {book.description && (
            <section className="mt-6">
              <h2 className="font-display font-bold">{t("description", script)}</h2>
              <p className="mt-2 max-w-3xl whitespace-pre-line font-serif text-[15px] leading-relaxed text-navy-600 dark:text-navy-300">
                {display(book.description, script)}
              </p>
            </section>
          )}

          {tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {tags.map((tag) => (
                <span key={tag} className="badge badge-brand">#{display(tag, script)}</span>
              ))}
            </div>
          )}

          <div className="mt-6 hidden md:block">{hasAvailable && (
            <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">✓ {display("Knjiga je dostupna – zatražite je bibliotekaru.", script)}</p>
          )}</div>
        </div>
      </div>

      {/* Sticky CTA na telefonu, iznad donje navigacije */}
      <div className="sticky bottom-20 z-30 md:hidden">
        <div className="flex items-center gap-3 rounded-2xl border border-navy-100 bg-white/95 p-2 shadow-lift backdrop-blur-xl dark:border-navy-800 dark:bg-navy-950/95">
          <div className="min-w-0 flex-1 pl-1">
            <p className={cn("truncate text-xs font-bold", hasAvailable ? "text-emerald-700 dark:text-emerald-300" : "text-gold-700 dark:text-gold-300")}>
              {hasAvailable ? `${t("available", script)} (${availableCount})` : t("unavailable", script)}
            </p>
            <p className="truncate text-[11px] text-navy-500 dark:text-navy-400">
              {copies.length} {display(copies.length === 1 ? "primerak" : "primeraka", script)}
            </p>
          </div>
          <div className="shrink-0">{cta}</div>
        </div>
      </div>

      <section aria-labelledby="primerci" className="reveal">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">{display("Fond", script)}</p>
            <h2 id="primerci" className="section-title mt-1">{t("copies", script)} ({copies.length})</h2>
          </div>
          {user && can(user.role, "catalog:write") && (
            <a
              href={`/api/admin/labels?bookId=${book.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="link-brand text-sm"
            >
              {display("Štampaj nalepnice (PDF)", script)}
            </a>
          )}
        </div>
        <div className="card stagger divide-y divide-navy-100 overflow-hidden dark:divide-navy-800">
          {copies.map((copy) => (
            <div key={copy.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm transition hover:bg-navy-50/60 dark:hover:bg-navy-800/40">
              <span className="font-mono text-navy-800 dark:text-navy-100">{copy.inventoryNumber}</span>
              <span className="text-navy-500 dark:text-navy-400">{copy.barcode}</span>
              <span className={`badge ${statusTone[copy.status] ?? "badge-neutral"}`}>
                {display(statusLabels[copy.status] ?? copy.status, script)}
              </span>
            </div>
          ))}
        </div>
      </section>

      {similar.length > 0 && (
        <section aria-labelledby="slicne" className="reveal">
          <div className="mb-4">
            <p className="eyebrow">
              {sameCategory ? display("Iz iste oblasti", script) : display("Možda vas zanima", script)}
            </p>
            <h2 id="slicne" className="section-title mt-1">{display("Slične knjige", script)}</h2>
          </div>
          <div className="stagger grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
            {similar.map((item) => (
              <BookCard
                key={item.id}
                book={item}
                script={script}
                availableCount={similarCounts.available.get(item.id) ?? 0}
                totalCount={similarCounts.total.get(item.id) ?? 0}
                canReserve={Boolean(user)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
