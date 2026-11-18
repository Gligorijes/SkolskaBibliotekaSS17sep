import { cookies } from "next/headers";
import Link from "next/link";
import Image from "next/image";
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

export default async function BookDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();

  const [book] = await db.select().from(books).where(eq(books.id, id)).limit(1);
  if (!book) {
    return <div className="card p-8 text-center"><p>{display("Knjiga nije pronađena.", script)}</p><Link href="/katalog" className="mt-3 inline-block text-school-700 underline">← {t("catalog", script)}</Link></div>;
  }
  const copies = await db.select().from(bookCopies).where(eq(bookCopies.bookId, id));
  const authors: string[] = JSON.parse(book.authors || "[]");
  const tags: string[] = JSON.parse(book.tags || "[]");
  const hasAvailable = copies.some((c) => c.status === "available");

  return (
    <div className="space-y-6">
      <Link href="/katalog" className="text-sm text-school-700 hover:underline dark:text-school-300">
        ← {t("catalog", script)}
      </Link>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <div className="relative mx-auto aspect-[2/3] w-48 overflow-hidden rounded-2xl bg-school-50 shadow dark:bg-slate-800 lg:mx-0 lg:w-full">
          {book.coverUrl ? (
            <Image src={book.coverUrl} alt={display(book.title, script)} fill sizes="220px" className="object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-6xl" aria-hidden>📚</div>
          )}
        </div>

        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{display(book.title, script)}</h1>
          {book.subtitle && <p className="mt-1 text-lg text-slate-500">{display(book.subtitle, script)}</p>}
          <p className="mt-2 text-school-700 dark:text-school-300">{display(authors.join(", "), script)}</p>

          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            {[
              [t("publisher", script), book.publisher],
              [t("year", script), book.publishYear?.toString()],
              ["ISBN", book.isbn],
              ["UDK / " + display("signatura", script), book.udk],
              [t("language", script), book.language],
              [t("pages", script), book.pages?.toString()],
            ].map(([label, value]) => value && (
              <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="font-medium">{display(value, script)}</dd>
              </div>
            ))}
          </dl>

          {book.description && (
            <section className="mt-6">
              <h2 className="font-bold">{t("description", script)}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {display(book.description, script)}
              </p>
            </section>
          )}

          {tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {tags.map((tag) => (
                <span key={tag} className="rounded-full bg-school-50 px-2.5 py-1 text-xs text-school-800 dark:bg-slate-800 dark:text-school-200">
                  #{display(tag, script)}
                </span>
              ))}
            </div>
          )}

          <div className="mt-6">
            {user ? (
              <ReserveButton bookId={book.id} script={script} disabled={hasAvailable} />
            ) : (
              <Link href="/prijava" className="btn inline-flex bg-school-700 text-white">
                {display("Prijavi se da bi rezervisali", script)}
              </Link>
            )}
            {hasAvailable && <p className="mt-2 text-sm text-emerald-600">✓ {display("Knjiga je dostupna – zatražite je bibliotekaru.", script)}</p>}
          </div>
        </div>
      </div>

      <section aria-labelledby="primerci">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="primerci" className="text-xl font-bold">{t("copies", script)} ({copies.length})</h2>
          {user && can(user.role, "catalog:write") && (
            <a
              href={`/api/admin/labels?bookId=${book.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-school-700 underline dark:text-school-300"
            >
              {display("Štampaj nalepnice (PDF)", script)}
            </a>
          )}
        </div>
        <div className="card divide-y">
          {copies.map((copy) => (
            <div key={copy.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <span className="font-mono">{copy.inventoryNumber}</span>
              <span className="text-slate-500">{copy.barcode}</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs dark:bg-slate-800">
                {display(statusLabels[copy.status] ?? copy.status, script)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
