/**
 * Trajno brisanje iz fonda.
 *
 * Za razliku od `DELETE /api/books/[id]` (otpis, soft delete koji čuva
 * istoriju), ovde se knjiga i svi njeni zavisni redovi fizički uklanjaju.
 * Redosled je bitan: `loans` ima FK ka `book_copies` bez `onDelete: cascade`,
 * pa se pozajmice moraju obrisati pre primeraka.
 *
 * Istu logiku koriste i administrativni API (UI) i skripta
 * `db/purge-books.ts` za jednokratni reset fonda.
 */
import { count, inArray } from "drizzle-orm";
import { auditJson } from "@/lib/audit";
import { db } from "@/db";
import {
  auditLogs,
  bookCopies,
  bookTags,
  books,
  loans,
  requiredReadings,
  reservations,
} from "@/db/schema";

export interface PurgeResult {
  books: number;
  copies: number;
  loans: number;
  reservations: number;
  requiredReadings: number;
  bookTags: number;
}

const emptyResult: PurgeResult = {
  books: 0,
  copies: 0,
  loans: 0,
  reservations: 0,
  requiredReadings: 0,
  bookTags: 0,
};

async function purge(
  actorId: string,
  ipHash: string | null,
  onlyIds?: string[],
): Promise<PurgeResult> {
  return db.transaction(async (tx) => {
    const targetIds =
      onlyIds ?? (await tx.select({ id: books.id }).from(books)).map((r) => r.id);
    if (targetIds.length === 0) return emptyResult;

    const copyIds = (
      await tx
        .select({ id: bookCopies.id })
        .from(bookCopies)
        .where(inArray(bookCopies.bookId, targetIds))
    ).map((r) => r.id);

    const [{ value: copies }] = await tx
      .select({ value: count() })
      .from(bookCopies)
      .where(inArray(bookCopies.bookId, targetIds));
    const [{ value: loansCount }] = copyIds.length
      ? await tx.select({ value: count() }).from(loans).where(inArray(loans.copyId, copyIds))
      : [{ value: 0 }];
    const [{ value: reservationsCount }] = await tx
      .select({ value: count() })
      .from(reservations)
      .where(inArray(reservations.bookId, targetIds));
    const [{ value: readingsCount }] = await tx
      .select({ value: count() })
      .from(requiredReadings)
      .where(inArray(requiredReadings.bookId, targetIds));
    const [{ value: tagsCount }] = await tx
      .select({ value: count() })
      .from(bookTags)
      .where(inArray(bookTags.bookId, targetIds));

    // Prvo pozajmice (FK bez cascade), zatim ostali zavisni redovi.
    if (copyIds.length) await tx.delete(loans).where(inArray(loans.copyId, copyIds));
    await tx.delete(reservations).where(inArray(reservations.bookId, targetIds));
    await tx.delete(requiredReadings).where(inArray(requiredReadings.bookId, targetIds));
    await tx.delete(bookTags).where(inArray(bookTags.bookId, targetIds));
    await tx.delete(bookCopies).where(inArray(bookCopies.bookId, targetIds));
    const removed = await tx
      .delete(books)
      .where(inArray(books.id, targetIds))
      .returning({ id: books.id });

    const result: PurgeResult = {
      books: removed.length,
      copies,
      loans: loansCount,
      reservations: reservationsCount,
      requiredReadings: readingsCount,
      bookTags: tagsCount,
    };

    // Audit se ne briše – ostaje trajni trag ko je i kada isprazio fond.
    await tx.insert(auditLogs).values({
      actorId,
      action: onlyIds ? "book.purged" : "fond.purged",
      entityType: "book",
      entityId: onlyIds?.[0] ?? null,
      newValue: auditJson({
        ...result,
        scope: onlyIds ? "single" : "all",
        bookIds: onlyIds ?? "all",
      }),
      ipHash,
    });

    return result;
  });
}

/** Trajno briše jednu knjigu i sve što je na nju vezano. */
export function purgeBook(id: string, actorId: string, ipHash: string | null) {
  return purge(actorId, ipHash, [id]);
}

/** Trajno briše ceo fond (knjige, primerke, pozajmice, rezervacije, lektiru, tagove). */
export function purgeAllBooks(actorId: string, ipHash: string | null) {
  return purge(actorId, ipHash);
}
