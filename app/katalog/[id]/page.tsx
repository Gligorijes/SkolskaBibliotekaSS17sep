import { cookies } from "next/headers";
import Link from "next/link";
import Image from "next/image";
import { BookOpen } from "lucide-react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies } from "@/db/schema";
import { display, type Script } from "@/lib/translit";
import { t } from "@/lib/i18n";
import { ReserveButton } from "@/components/reserve-button";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";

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

export default async function BookDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();

  const [book] = await db.select().from(books).where(eq(books.id, id)).limit(1);
  if (!book) {
    return <div className="card p-8 text-center"><p className="text-navy-600 dark:text-navy-300">{display("Knjiga nije pronađena.", script)}</p><Link href="/katalog" className="link-brand mt-3 inline-block">← {t("catalog", script)}</Link></div>;
  }
  const copies = await db.select().from(bookCopies).where(eq(bookCopies.bookId, id));
  const authors: string[] = JSON.parse(book.authors || "[]");
  const tags: string[] = JSON.parse(book.tags || "[]");
  const hasAvailable = copies.some((c) => c.status === "available");

  return (
    <div className="space-y-6">
      <Link href="/katalog" className="link-brand animate-fade-in inline-flex w-fit items-center gap-1 text-sm">
        ← {t("catalog", script)}
      </Link>

      <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
        <div className="animate-scale-in relative mx-auto aspect-[2/3] w-48 overflow-hidden rounded-2xl bg-gradient-to-br from-navy-100 to-navy-200 shadow-lift ring-1 ring-black/5 dark:from-navy-800 dark:to-navy-900 lg:mx-0 lg:w-full">
          {book.coverUrl ? (
            <Image src={book.coverUrl} alt={display(book.title, script)} fill sizes="240px" className="object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-navy-400 dark:text-navy-500" aria-hidden>
              <BookOpen size={56} />
            </div>
          )}
        </div>

        <div className="stagger">
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{display(book.title, script)}</h1>
          {book.subtitle && <p className="mt-1 text-lg text-navy-500 dark:text-navy-400">{display(book.subtitle, script)}</p>}
          <p className="mt-2 font-medium text-brand-700 dark:text-brand-300">{display(authors.join(", "), script)}</p>

          <dl className="stagger mt-6 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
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
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-navy-600 dark:text-navy-300">
                {display(book.description, script)}
              </p>
            </section>
          )}

          {tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {tags.map((tag) => (
                <span key={tag} className="badge badge-brand">
                  #{display(tag, script)}
                </span>
              ))}
            </div>
          )}

          <div className="mt-6">
            {user ? (
              <ReserveButton bookId={book.id} script={script} disabled={hasAvailable} />
            ) : (
              <Link href="/prijava" className="btn btn-primary">
                {display("Prijavi se da bi rezervisali", script)}
              </Link>
            )}
            {hasAvailable && <p className="mt-3 text-sm font-medium text-emerald-600 dark:text-emerald-400">✓ {display("Knjiga je dostupna – zatražite je bibliotekaru.", script)}</p>}
          </div>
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
    </div>
  );
}
