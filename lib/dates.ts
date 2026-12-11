/**
 * Datumi i vreme u formatu DD.MM.YYYY. i zoni Europe/Belgrade.
 */
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { sr, srLatn } from "date-fns/locale";

export const TIME_ZONE = "Europe/Belgrade";

/** Tačno godinu dana pre sada (za upite koji gledaju skorašnju aktivnost). */
export function oneYearAgo(): Date {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  return d;
}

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

function inputDate(value: Date | string): Date {
  return typeof value === "string" ? parseISO(value) : value;
}

/** Broj dana do isteka (negativan = kašnjenje), po kalendaru Europe/Belgrade. */
export function daysUntil(value: Date | string): number {
  return schoolDaysBetween(new Date(), value);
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

/** Početak kalendarskog dana u Europe/Belgrade (00:00 lokalno, DST-safe). */
export function startOfSchoolDay(value: Date | string): Date {
  const parts = zonedParts(inputDate(value));
  return zonedToUtc({ ...parts, hour: 0, minute: 0, second: 0 });
}

/** Dodaje kalendarske dane od početka lokalnog dana (za rokovi i retenciju). */
export function addSchoolCalendarDays(value: Date | string, days: number): Date {
  return addSchoolDays(startOfSchoolDay(value), days);
}

/** Broj dana od epoha po lokalnom kalendaru – razlika nije poremećena DST-om. */
export function schoolCalendarDayNumber(value: Date | string): number {
  const { year, month, day } = zonedParts(inputDate(value));
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

/** Broj kalendarskih dana između dva trenutka u Europe/Belgrade. */
export function schoolDaysBetween(from: Date | string, to: Date | string): number {
  return schoolCalendarDayNumber(to) - schoolCalendarDayNumber(from);
}

/** Mesec/u godini po školskoj zoni (ne po UTC ni TZ servera). */
export function schoolCalendarMonth(value: Date | string): number {
  return zonedParts(inputDate(value)).month;
}

/** Početak lokalnog meseca u Europe/Belgrade. */
export function startOfSchoolMonth(value: Date | string): Date {
  const parts = zonedParts(inputDate(value));
  return zonedToUtc({ ...parts, day: 1, hour: 0, minute: 0, second: 0 });
}
