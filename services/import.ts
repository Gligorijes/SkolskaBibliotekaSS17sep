/**
 * Uvoz knjiga iz CSV / Excel fajlova.
 * - CSV se parsira pomoću csv-parse, XLSX pomoću exceljs.
 * - Ćirilica i latinica se normalizuju u `searchText`.
 * - Zaštita od CSV formula injection: ćelije koje počinju sa = + - @ ili
 *   kontrolnim znakom dobijaju vodeći apostrof pre upisa u bazu.
 */
import { parse } from "csv-parse/sync";
import ExcelJS from "exceljs";
import { z } from "zod";
import { searchKey } from "@/lib/translit";

const bookRowSchema = z.object({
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

const HEADER_ALIASES: Record<string, keyof BookRow> = {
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

/** Parsira CSV tekst u niz objekata sa sirovim ćelijama. */
async function parseCsv(buffer: Buffer): Promise<Array<Record<string, string>>> {
  const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
  const records = parse(text, {
    columns: (headers: string[]) => headers.map((h) => normalizeHeader(h)),
    skip_empty_lines: true,
    trim: true,
    bom: true,
    relax_column_count: true,
  }) as Array<Record<string, unknown>>;
  return records.map((r) =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? "" : String(v)])),
  );
}

/** Parsira XLSX (prvi list, prvi red = zaglavlje). */
async function parseXlsx(buffer: Buffer): Promise<Array<Record<string, string>>> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
  const sheet = wb.worksheets[0];
  if (!sheet) return [];
  const rows: Array<Record<string, string>> = [];
  let headers: string[] = [];
  sheet.eachRow((row, rowNumber) => {
    const cells = row.values as Array<unknown>;
    if (rowNumber === 1) {
      headers = cells.slice(1).map((h) => normalizeHeader(String(h ?? "")));
      return;
    }
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (!h) return;
      const v = cells[i + 1];
      obj[h] = v == null ? "" : String(v);
    });
    rows.push(obj);
  });
  return rows;
}

/**
 * Priprema pregled uvoza bez upisa u bazu.
 */
export async function previewImport(
  buffer: Buffer,
  fileName: string,
): Promise<ImportPreview> {
  const isExcel = /\.(xlsx|xlsm)$/i.test(fileName);
  const rawRows = isExcel ? await parseXlsx(buffer) : await parseCsv(buffer);
  const valid: BookRow[] = [];
  const errors: ImportError[] = [];
  let sanitizedCount = 0;

  rawRows.forEach((raw, index) => {
    const mapped: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw)) {
      const target = HEADER_ALIASES[key];
      if (!target) continue;
      const safe = sanitizeCell(value);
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

  return { total: rawRows.length, valid, errors, sanitizedCount };
}
