/**
 * Uvoz knjiga iz CSV / Excel fajlova.
 * - CSV se parsira pomoću csv-parse, XLSX pomoću exceljs.
 * - Ćirilica i latinica se normalizuju u `searchText`.
 * - Zaglavlja se mogu eksplicitno mapirati u UI-ju (ANALYZE → PREVIEW → COMMIT).
 * - Zaštita od CSV formula injection: ćelije koje počinju sa = + - @ ili
 *   kontrolnim znakom dobijaju vodeći apostrof pre upisa u bazu.
 */
import { parse } from "csv-parse/sync";
import { z } from "zod";
import { searchKey } from "@/lib/translit";

/** Tvrdo ograničenje broja redova (zaštita od memory/DB DoS). */
export const MAX_IMPORT_ROWS = 10_000;

function rowLimitError(): Error & { status: number } {
  return Object.assign(
    new Error(`Fajl ima previše redova. Maksimalno ${MAX_IMPORT_ROWS}.`),
    { status: 400 },
  );
}

export const BOOK_IMPORT_FIELDS = [
  "title", "authors", "publisher", "publishYear", "isbn",
  "udk", "category", "pages", "description", "language",
] as const;
export type BookField = (typeof BOOK_IMPORT_FIELDS)[number];
export type ColumnMapping = Partial<Record<string, BookField>>;

export const bookRowSchema = z.object({
  title: z.string().min(1).max(400),
  authors: z.string().min(1),
  publisher: z.string().max(200).optional(),
  publishYear: z.coerce.number().int().min(1000).max(2100).optional().nullable(),
  isbn: z.string().max(32).optional(),
  udk: z.string().max(64).optional(),
  category: z.string().max(120).optional(),
  pages: z.coerce.number().int().min(1).max(10000).optional().nullable(),
  description: z.string().optional(),
  language: z.string().max(40).optional(),
});

export type BookRow = z.infer<typeof bookRowSchema>;

export interface ImportError {
  row: number;
  message: string;
}

export interface ImportPreview {
  total: number;
  valid: BookRow[];
  errors: ImportError[];
  sanitizedCount: number;
}

export interface ImportHeader {
  key: string;
  label: string;
}

export interface ImportAnalysis {
  headers: ImportHeader[];
  suggestedMapping: ColumnMapping;
  sampleRows: Array<Record<string, string>>;
}

/** Mapira broj/autora u niz. */
export function splitAuthors(raw: string): string[] {
  return raw.split(/[,;]|\s+i\s+/i).map((a) => a.trim()).filter(Boolean);
}

/** Vrednosti za upis u tabelu books iz jednog validnog reda. */
export function bookValuesFromRow(row: BookRow) {
  const isbn = row.isbn?.trim() || null;
  return {
    title: row.title,
    authors: JSON.stringify(splitAuthors(row.authors)),
    publisher: row.publisher || null,
    publishYear: row.publishYear ?? null,
    isbn,
    udk: row.udk || null,
    category: row.category || null,
    pages: row.pages ?? null,
    description: row.description || null,
    language: row.language || "srpski",
    tags: "[]",
    searchText: searchKey([row.title, row.authors, row.publisher ?? ""].join(" ")),
  };
}

const HEADER_ALIASES: ColumnMapping = {
  naslov: "title", title: "title",
  autor: "authors", autori: "authors", authors: "authors",
  izdavac: "publisher", izdavač: "publisher", publisher: "publisher",
  godina: "publishYear", publishyear: "publishYear", year: "publishYear",
  isbn: "isbn",
  udk: "udk", signatura: "udk",
  kategorija: "category", category: "category",
  stranica: "pages", pages: "pages", brojstranica: "pages",
  opis: "description", description: "description",
  jezik: "language", language: "language",
};

/** Vraća true ako je vrednost promenjena zbog zaštite od formula injection. */
function sanitizeCell(value: string): { value: string; changed: boolean } {
  if (/^[\s]*[=+\-@\t\r]/.test(value)) {
    return { value: `'${value}`, changed: true };
  }
  return { value, changed: false };
}

function normalizeHeader(raw: string): string {
  return searchKey(raw).replace(/[^a-z]/g, "");
}

/** Parsira fajl i vraća originalna zaglavlja + sirove redove. */
async function parseRows(
  buffer: Buffer,
  fileName: string,
): Promise<{ headers: ImportHeader[]; rows: Array<Record<string, string>> }> {
  const isExcel = /\.(xlsx|xlsm)$/i.test(fileName);
  if (isExcel) {
    // ExcelJS se učitava samo za XLSX – CSV uvoz ostaje brz i bez teškog paketa.
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
    const sheet = wb.worksheets[0];
    if (!sheet) return { headers: [], rows: [] };
    if (sheet.rowCount > MAX_IMPORT_ROWS + 1) throw rowLimitError();
    const seen = new Set<string>();
    const headers: ImportHeader[] = [];
    const rows: Array<Record<string, string>> = [];
    sheet.eachRow((row, rowNumber) => {
      const cells = row.values as Array<unknown>;
      if (rowNumber === 1) {
        for (const h of cells.slice(1)) {
          const label = String(h ?? "");
          const key = normalizeHeader(label);
          if (key && !seen.has(key)) {
            seen.add(key);
            headers.push({ key, label });
          }
        }
        return;
      }
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        const v = cells[i + 1];
        obj[h.key] = v == null ? "" : String(v);
      });
      rows.push(obj);
    });
    return { headers, rows };
  }

  const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
  let originals: string[] = [];
  const records = parse(text, {
    columns: (headers: string[]) => {
      originals = headers.map((h) => String(h ?? ""));
      return originals.map((h) => normalizeHeader(h));
    },
    skip_empty_lines: true,
    trim: true,
    bom: true,
    relax_column_count: true,
    // Čitamo jedan red više da bismo otkrili (ne samo tiho presekli) fajl
    // koji prelazi limit.
    to_line: MAX_IMPORT_ROWS + 2,
  }) as Array<Record<string, unknown>>;
  if (records.length > MAX_IMPORT_ROWS) throw rowLimitError();
  const seen = new Set<string>();
  const headers: ImportHeader[] = originals
    .map((label) => ({ key: normalizeHeader(label), label }))
    .filter((h) => h.key && !seen.has(h.key) && Boolean(seen.add(h.key)));
  const rows = records.map((r) =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? "" : String(v)])),
  );
  return { headers, rows };
}

/** Korak 1: analiza zaglavlja i predlog mapiranja (bez validacije redova). */
export async function analyzeImport(buffer: Buffer, fileName: string): Promise<ImportAnalysis> {
  const { headers, rows } = await parseRows(buffer, fileName);
  const suggestedMapping: ColumnMapping = {};
  for (const h of headers) {
    const target = HEADER_ALIASES[h.key];
    if (target) suggestedMapping[h.key] = target;
  }
  return { headers, suggestedMapping, sampleRows: rows.slice(0, 5) };
}

/**
 * Korak 2: pregled uvoza bez upisa u bazu.
 * Ako `mapping` nije dat, koristi se automatsko mapiranje po aliasima (kompatibilnost).
 */
export async function previewImport(
  buffer: Buffer,
  fileName: string,
  mapping?: ColumnMapping,
): Promise<ImportPreview> {
  const { headers, rows } = await parseRows(buffer, fileName);
  const effective: ColumnMapping = mapping ?? (() => {
    const auto: ColumnMapping = {};
    for (const h of headers) if (HEADER_ALIASES[h.key]) auto[h.key] = HEADER_ALIASES[h.key];
    return auto;
  })();

  const valid: BookRow[] = [];
  const errors: ImportError[] = [];
  let sanitizedCount = 0;

  rows.forEach((raw, index) => {
    const mapped: Record<string, string> = {};
    for (const [sourceKey, target] of Object.entries(effective)) {
      if (!target) continue;
      const safe = sanitizeCell(String(raw[sourceKey] ?? ""));
      if (safe.changed) sanitizedCount++;
      mapped[target] = safe.value;
    }
    const parsed = bookRowSchema.safeParse(mapped);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      errors.push({
        row: index + 2,
        message: first ? `${first.path.join(".") || "red"}: ${first.message}` : "Neispravan red.",
      });
      return;
    }
    valid.push(parsed.data);
  });

  return { total: rows.length, valid, errors, sanitizedCount };
}
