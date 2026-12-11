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

    // Pisanje/izvoz mora da proizvede validan ZIP/XLSX (PK magični bajtovi),
    // jer exceljs za pisanje koristi archiver (glob override) — a za čitanje
    // unzipper (Zip Slip fix). Oba puta su pokrivena istim overrides.
    expect(buffer.subarray(0, 2).toString("latin1")).toBe("PK");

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

    // Round-trip: ono što exceljs napiše, exceljs i pročita nazad (isto stanje).
    const { default: ExcelJS2 } = await import("exceljs");
    const reloaded = new ExcelJS2.Workbook();
    await reloaded.xlsx.load(buffer as unknown as Parameters<typeof reloaded.xlsx.load>[0]);
    const reloadedSheet = reloaded.getWorksheet("Knjige");
    expect(reloadedSheet?.getRow(2).getCell(1).value).toBe("Test knjiga");
    expect(reloadedSheet?.getRow(2).getCell(3).value).toBe("978-86-1234-56-7");
  });
});
