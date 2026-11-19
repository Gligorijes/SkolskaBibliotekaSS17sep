import { describe, expect, it, vi } from "vitest";
import {
  fetchGoogleIsbn,
  isbn10To13,
  lookupLocalIsbn,
  normalizeIsbn,
  resolveIsbn,
} from "@/lib/isbn-metadata";

describe("normalizeIsbn", () => {
  it("uklanja crtice i razmake iz ISBN-13", () => {
    expect(normalizeIsbn("978-86-7470-433-2")).toBe("9788674704332");
    expect(normalizeIsbn("978 86 7470 433 2")).toBe("9788674704332");
  });

  it("pretvara ISBN-10 u kanonski ISBN-13", () => {
    expect(normalizeIsbn("86-7470-433-6")).toBe("9788674704332");
    expect(isbn10To13("8674704336")).toBe("9788674704332");
  });

  it("podržava završno slovo X kod ISBN-10", () => {
    expect(normalizeIsbn("0-8044-2957-X")).toBe("9780804429573");
  });

  it("odbija neispravan unos", () => {
    expect(normalizeIsbn("")).toBeNull();
    expect(normalizeIsbn("123")).toBeNull();
    expect(normalizeIsbn("abcdefghij")).toBeNull();
    expect(normalizeIsbn(null)).toBeNull();
  });
});

describe("lokalni registar ISBN-a", () => {
  it("pronalazi domaće izdanje koje javni servisi nemaju", () => {
    const book = lookupLocalIsbn("9788674704332");
    expect(book).not.toBeNull();
    expect(book?.title).toBe("Prokleta avlija");
    expect(book?.authors).toEqual(["Ivo Andrić"]);
    expect(book?.source).toBe("local");
  });

  it("resolveIsbn vraća lokalni rezultat bez spoljnog upita", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const result = await resolveIsbn("978-8674704332", fetcher);
    expect(result.status).toBe("found");
    if (result.status === "found") {
      expect(result.book.title).toBe("Prokleta avlija");
      expect(result.book.isbn).toBe("9788674704332");
      expect(result.book.source).toBe("local");
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("resolveIsbn odbija neispravan ISBN", async () => {
    const result = await resolveIsbn("abc", vi.fn<typeof fetch>());
    expect(result).toEqual({
      status: "error",
      httpStatus: 400,
      message: "Unesite validan ISBN (10 ili 13 cifara).",
    });
  });
});

describe("spoljni izvori ISBN metapodataka", () => {
  it("vraća jasnu poruku kada je Google Books kvota iscrpljena (429)", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 429 } }), { status: 429 }),
    );
    const result = await fetchGoogleIsbn("9788674704332", fetcher);
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.httpStatus).toBe(503);
      expect(result.message).toContain("privremeno nedostupan");
      expect(result.message).toContain("ograničenja");
    }
  });

  it("vraća not_found kada nijedan izvor nema podatke", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("googleapis.com/books")) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      if (url.includes("openlibrary.org/api/books")) {
        return new Response(JSON.stringify({}), { status: 200 });
      }
      return new Response("", { status: 404 });
    });
    const result = await resolveIsbn("9781234567897", fetcher);
    expect(result).toEqual({ status: "not_found" });
  });
});
