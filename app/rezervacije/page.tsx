import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { reservations, books } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { display, type Script, resolveScript } from "@/lib/translit";
import { statusLabel } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import Link from "next/link";
import { CancelReservationButton } from "@/components/cancel-reservation-button";
import { EmptyState } from "@/components/empty-state";

export const metadata = pageMetadata("Moje rezervacije");

export const dynamic = "force-dynamic";

export default async function ReservationsPage() {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);
  const user = await getCurrentUser();
  if (!user) return <p className="card p-6">{display("Prijavite se da biste videli rezervacije.", script)}</p>;

  const rows = await db
    .select({ reservation: reservations, book: books })
    .from(reservations)
    .innerJoin(books, eq(reservations.bookId, books.id))
    .where(eq(reservations.userId, user.id))
    .orderBy(desc(reservations.reservedAt))
    .limit(100);

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">{display("Čitalački nalog", script)}</p>
        <h1 className="page-title mt-1">{display("Moje rezervacije", script)}</h1>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title={display("Nemate rezervacija", script)}
          description={display("Kada rezervišete knjigu iz kataloga, ovde ćete pratiti njen status i rok za preuzimanje.", script)}
          actionHref="/katalog"
          actionLabel={display("Istraži katalog", script)}
        />
      ) : (
        <div className="space-y-3">
          {rows.map(({ reservation, book }) => (
            <div key={reservation.id} className="card card-hover flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <Link href={`/katalog/${book.id}`} className="font-semibold hover:text-brand-700 dark:hover:text-brand-300">{display(book.title, script)}</Link>
                <p className="mt-1 text-xs text-navy-500 dark:text-navy-400">
                  {display("Rezervisano", script)}: {formatDate(reservation.reservedAt)}
                  {reservation.expiresAt && ` · ${display("Preuzmite do", script)}: ${formatDate(reservation.expiresAt)}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className={`badge ${
                  reservation.status === "ready"
                    ? "badge-ok"
                    : reservation.status === "waiting"
                      ? "badge-warn"
                      : reservation.status === "cancelled" || reservation.status === "expired"
                        ? "badge-danger"
                        : "badge-brand"
                }`}>
                  {statusLabel(reservation.status, script)}
                </span>
                {(reservation.status === "waiting" || reservation.status === "ready") && (
                  <CancelReservationButton id={reservation.id} script={script} />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

