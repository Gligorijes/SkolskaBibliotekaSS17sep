/**
 * Datumi i vreme u formatu DD.MM.YYYY. i zoni Europe/Belgrade.
 */
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { srLatn } from "date-fns/locale";

export const TIME_ZONE = "Europe/Belgrade";

export function formatDate(value: Date | string): string {
  const d = typeof value === "string" ? parseISO(value) : value;
  return format(d, "dd.MM.yyyy.");
}

export function formatDateTime(value: Date | string): string {
  const d = typeof value === "string" ? parseISO(value) : value;
  return `${format(d, "dd.MM.yyyy.")} ${format(d, "HH:mm")}`;
}

export function relativeDate(value: Date | string): string {
  const d = typeof value === "string" ? parseISO(value) : value;
  return formatDistanceToNow(d, { addSuffix: true, locale: srLatn });
}

/** Broj dana do isteka (negativan = kašnjenje). */
export function daysUntil(value: Date | string): number {
  const d = typeof value === "string" ? parseISO(value) : value;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(d);
  end.setHours(0, 0, 0, 0);
  return Math.round((end.getTime() - start.getTime()) / 86400000);
}
