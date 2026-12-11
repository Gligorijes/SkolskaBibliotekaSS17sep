/**
 * Transliteracija ćirilica ↔ latinica za srpski jezik.
 * Koristi se za prikaz interfejsa i podataka; izbor pisma se pamti u kolačiću.
 *
 * Napomena: pretraga knjiga koristi istu funkciju da bi "Ivo Andrić" pronašlo
 * "Иво Андрић" (vidi app/api/books/route.ts).
 */

export type Script = "latin" | "cyrillic";

/** Podrazumevano pismo za prvi ulaz (bez kolačića). */
export const DEFAULT_SCRIPT: Script = "cyrillic";

export function resolveScript(cookieValue: string | undefined | null): Script {
  if (cookieValue === "latin") return "latin";
  if (cookieValue === "cyrillic") return "cyrillic";
  return DEFAULT_SCRIPT;
}

const latinToCyrillicMap: Array<[string, string]> = [
  ["Dž", "Џ"], ["dž", "џ"], ["DŽ", "Џ"],
  ["Lj", "Љ"], ["lj", "љ"], ["LJ", "Љ"],
  ["Nj", "Њ"], ["nj", "њ"], ["NJ", "Њ"],
  ["A", "А"], ["B", "Б"], ["V", "В"], ["G", "Г"], ["D", "Д"],
  ["Đ", "Ђ"], ["E", "Е"], ["Ž", "Ж"], ["Z", "З"], ["I", "И"],
  ["J", "Ј"], ["K", "К"], ["L", "Л"], ["M", "М"], ["N", "Н"],
  ["O", "О"], ["P", "П"], ["R", "Р"], ["S", "С"], ["T", "Т"],
  ["U", "У"], ["F", "Ф"], ["H", "Х"], ["C", "Ц"], ["Č", "Ч"],
  ["Ć", "Ћ"], ["Š", "Ш"],
  // Strana slova koja srpska latinica nema — standardna transkripcija:
  // Q→К, W→В, X→Кс, Y→Ј (tako "Wolf"→"Волф", "Xavier"→"Ксавиер").
  ["Q", "К"], ["W", "В"], ["X", "Кс"], ["Y", "Ј"],
  ["a", "а"], ["b", "б"], ["v", "в"], ["g", "г"], ["d", "д"],
  ["đ", "ђ"], ["e", "е"], ["ž", "ж"], ["z", "з"], ["i", "и"],
  ["j", "ј"], ["k", "к"], ["l", "л"], ["m", "м"], ["n", "н"],
  ["o", "о"], ["p", "п"], ["r", "р"], ["s", "с"], ["t", "т"],
  ["u", "у"], ["f", "ф"], ["h", "х"], ["c", "ц"], ["č", "ч"],
  ["ć", "ћ"], ["š", "ш"],
  ["q", "к"], ["w", "в"], ["x", "кс"], ["y", "ј"],
];

const cyrillicToLatinMap: Array<[string, string]> = [
  ["Џ", "Dž"], ["џ", "dž"], ["Љ", "Lj"], ["љ", "lj"],
  ["Њ", "Nj"], ["њ", "nj"],
  ["А", "A"], ["Б", "B"], ["В", "V"], ["Г", "G"], ["Д", "D"],
  ["Ђ", "Đ"], ["Е", "E"], ["Ж", "Ž"], ["З", "Z"], ["И", "I"],
  ["Ј", "J"], ["К", "K"], ["Л", "L"], ["М", "M"], ["Н", "N"],
  ["О", "O"], ["П", "P"], ["Р", "R"], ["С", "S"], ["Т", "T"],
  ["У", "U"], ["Ф", "F"], ["Х", "H"], ["Ц", "C"], ["Ч", "Č"],
  ["Ћ", "Ć"], ["Ш", "Š"],
  ["а", "a"], ["б", "b"], ["в", "v"], ["г", "g"], ["д", "d"],
  ["ђ", "đ"], ["е", "e"], ["ж", "ž"], ["з", "z"], ["и", "i"],
  ["ј", "j"], ["к", "k"], ["л", "l"], ["м", "m"], ["н", "n"],
  ["о", "o"], ["п", "p"], ["р", "r"], ["с", "s"], ["т", "t"],
  ["у", "u"], ["ф", "f"], ["х", "h"], ["ц", "c"], ["ч", "č"],
  ["ћ", "ć"], ["ш", "š"],
];

function replaceAll(text: string, map: Array<[string, string]>): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    let matched = false;
    for (const [from, to] of map) {
      if (text.startsWith(from, i)) {
        out += to;
        i += from.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      out += text[i];
      i += 1;
    }
  }
  return out;
}

export function toCyrillic(text: string): string {
  return replaceAll(text, latinToCyrillicMap);
}

export function toLatin(text: string): string {
  return replaceAll(text, cyrillicToLatinMap);
}

export function containsCyrillic(text: string): boolean {
  return /[\u0400-\u04FF]/.test(text);
}

/** Prikaz teksta u izabranom pismu. */
export function display(text: string, script: Script): string {
  if (!text) return text;
  if (script === "cyrillic") return toCyrillic(text);
  return toLatin(text);
}

/**
 * Normalizacija za pretragu: sve na latinica, lowercase, bez dijakritika.
 * "Иво Андрић" i "Ivo Andrić" daju isti ključ.
 */
export function searchKey(text: string): string {
  return toLatin(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/ž/g, "z")
    .replace(/č/g, "c")
    .replace(/ć/g, "c")
    .replace(/š/g, "s")
    // I strana slova (q/w/x/y) svode se na istu transkripciju kao ćirilica,
    // pa "Xavier", "Ксавиер" i "Ksavier" daju isti ključ.
    .replace(/q/g, "k")
    .replace(/w/g, "v")
    .replace(/x/g, "ks")
    .replace(/y/g, "j");
}
