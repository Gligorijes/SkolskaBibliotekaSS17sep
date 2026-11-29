/**
 * Datumi i vreme u formatu DD.MM.YYYY. i zoni Europe/Belgrade.
 */
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { sr, srLatn } from "date-fns/locale";

export const TIME_ZONE = "Europe/Belgrade";

export function formatDate(value: Date | string): string {
  const d = typeof value === "string" ? parseISO(value) : value;
  return format(d, "dd.MM.yyyy.");
}

export function formatDateTime(value: Date | string): string {
  const d = typeof value === "string" ? parseISO(value) : value;
  return `${format(d, "dd.MM.yyyy.")} ${format(d, "HH:mm")}`;
}

export function relativeDate(value: Date | string, script: "latin" | "cyrillic" = "latin"): string {
  const d = typeof value === "string" ? parseISO(value) : value;
  return formatDistanceToNow(d, {
    addSuffix: true,
    locale: script === "cyrillic" ? sr : srLatn,
  });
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

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function zonedParts(date: Date): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const values: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") values[part.type] = part.value;
  }
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

function zonedToUtc(parts: ZonedParts): Date {
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const offsetAt = (instant: number): number => {
    const local = zonedParts(new Date(instant));
    return (
      Date.UTC(
        local.year,
        local.month - 1,
        local.day,
        local.hour,
        local.minute,
        local.second,
      ) - instant
    );
  };
  // Prva korekcija oduzima lokalni UTC ofset. Druga se koristi samo ako je
  // ciljni dan preseao prelaz na letnje/zimsko računanje vremena.
  const first = asUtc - offsetAt(asUtc);
  const second = asUtc - offsetAt(first);
  return new Date(second);
}

/**
 * Dodaje `days` kalendarskih dana, čuvajući lokalno vreme škole.
 * Sabiranje milisekundi pravi grešku oko DST-a, pa rokovi pozajmica koriste
 * ovu funkciju.
 */
export function addSchoolDays(from: Date, days: number): Date {
  const parts = zonedParts(from);
  return zonedToUtc({ ...parts, day: parts.day + days });
}
