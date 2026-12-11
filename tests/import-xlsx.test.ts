import { describe, expect, it } from "vitest";
import { analyzeImport } from "@/services/import";

describe("XLSX uvoz", () => {
  it("čita prvi list i vraća zaglavlja i redove", async () => {
    const { default: ExcelJS } = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Knjige");
    sheet.addRow(["Naslov", "Autor", "ISBN"]);
    sheet.addRow(["Test knjiga", "Petar Petrović", "978-86-1234-56-7"]);

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const analysis = await analyzeImport(buffer, "knjige.xlsx");

    expect(analysis.headers.map((header) => header.label)).toEqual([
      "Naslov",
      "Autor",
      "ISBN",
    ]);
    expect(analysis.sampleRows).toHaveLength(1);
    expect(Object.values(analysis.sampleRows[0])).toEqual([
      "Test knjiga",
      "Petar Petrović",
      "978-86-1234-56-7",
    ]);
  });
});
