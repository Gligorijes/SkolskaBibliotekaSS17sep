import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { and, eq, isNull, lt } from "drizzle-orm";
import { db } from "@/db";
import { loans, books, bookCopies, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { display, type Script } from "@/lib/translit";
import { formatDate, daysUntil } from "@/lib/dates";

export const metadata = pageMetadata("Kašnjenja");

export const dynamic = "force-dynamic";

export default async function OverduePage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const me = await getCurrentUser();
  if (!me || !can(me.role, "loan:read:all")) {
    return <p className="card p-6">{display("Nemaš ovlašćenje za ovu stranicu.", script)}</p>;
  }

  const rows = await db
    .select({
      loan: loans,
      title: books.title,
      user: { firstName: users.firstName, lastName: users.lastName, grade: users.grade, department: users.department },
    })
    .from(loans)
    .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
    .innerJoin(books, eq(bookCopies.bookId, books.id))
    .innerJoin(users, eq(loans.userId, users.id))
    .where(and(isNull(loans.returnedAt), lt(loans.dueAt, new Date())))
    .orderBy(loans.dueAt);

  // Grupisanje po odeljenju za razredne starešine.
  const groups = rows.reduce<Record<string, typeof rows>>((acc, r) => {
    const key = r.user.department ?? "nepoznato";
    (acc[key] ??= []).push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">{display("Potrebna pažnja", script)}</p>
        <h1 className="page-title mt-1">{display("Kašnjenja po odeljenjima", script)}</h1>
      </div>
      {rows.length === 0 && <p className="card p-8 text-center text-navy-500 dark:text-navy-400">{display("Nema kašnjenja.", script)}</p>}
      {Object.entries(groups).map(([dept, items]) => (
        <section key={dept} className="card p-5">
          <h2 className="section-title mb-3">{dept} <span className="text-sm font-normal text-navy-500 dark:text-navy-400">({items.length})</span></h2>
          <div className="space-y-2">
            {items.map(({ loan, title, user }) => (
              <div key={loan.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-navy-50 p-3 text-sm dark:bg-navy-800/60">
                <span className="font-medium text-navy-800 dark:text-navy-100">{user.firstName} {user.lastName}</span>
                <span className="text-navy-500 dark:text-navy-400">{display(title, script)}</span>
                <span className="font-medium text-red-600 dark:text-red-400">{-daysUntil(loan.dueAt)} d. · {formatDate(loan.dueAt)}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}


