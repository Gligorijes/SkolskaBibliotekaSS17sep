import { describe, expect, it } from "vitest";
import { display, searchKey, toCyrillic, toLatin } from "@/lib/translit";
import { escapeCsvCell, safeExternalUrl, stripHtml } from "@/lib/sanitize";

describe("transliteracija", () => {
  it("latinica i ćirilica daju isti ključ za pretragu", () => {
    expect(searchKey("Ivo Andrić")).toBe(searchKey("Иво Андрић"));
    expect(searchKey("Đura Jakšić")).toBe(searchKey("Ђура Јакшић"));
  });

  it("prikaz poštuje izabrano pismo", () => {
    expect(display("Biblioteka", "cyrillic")).toBe("Библиотека");
    expect(toLatin("Библиотека")).toBe("Biblioteka");
    expect(toCyrillic("Škola")).toBe("Школа");
  });
});

describe("sanitizacija i SSRF", () => {
  it("uklanja HTML i dekoduje entitete", () => {
    expect(stripHtml("<script>x()</script><p>Ivo <b>Andrić</b> &amp; đ</p>")).toBe("Ivo Andrić & đ");
  });

  it("odbija privatne adrese, http i kredencijale", () => {
    expect(safeExternalUrl("http://example.com/slika.jpg")).toBeNull();
    expect(safeExternalUrl("https://localhost/admin")).toBeNull();
    expect(safeExternalUrl("https://192.168.1.1/")).toBeNull();
    expect(safeExternalUrl("https://user:pass@example.com/")).toBeNull();
  });

  it("dozvoljava samo navedene domene", () => {
    expect(safeExternalUrl("https://books.google.com/books/a.jpg", ["books.google.com"])).toContain("books.google.com");
    expect(safeExternalUrl("https://zlonamerno.com/a.jpg", ["books.google.com"])).toBeNull();
  });

  it("štiti od CSV formula injection", () => {
    expect(escapeCsvCell("=SUM(A1:A9)")).toBe("\"'=SUM(A1:A9)\"");
    expect(escapeCsvCell("@cmd")).toBe("\"'@cmd\"");
    expect(escapeCsvCell("Ivo Andrić")).toBe("\"Ivo Andrić\"");
  });
});
