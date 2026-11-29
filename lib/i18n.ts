/**
 * Rečnik interfejsa (latinica je izvorna). Prikaz u ćirilici dobija se
 * automatskom transliteracijom (`display`).
 */
import { display, type Script } from "./translit";

const dictionary = {
  schoolName: "Srednja škola „17. septembar“",
  library: "Školska biblioteka",
  home: "Početna",
  catalog: "Katalog",
  myLoans: "Moje pozajmice",
  reservations: "Rezervacije",
  profile: "Moj profil",
  about: "O biblioteci",
  login: "Prijava",
  logout: "Odjavi se",
  search: "Pretraga",
  searchPlaceholder: "Naslov, autor, ISBN...",
  newBooks: "Nove knjige",
  mostRead: "Najčitanije",
  requiredReading: "Lektira za moj razred",
  activeLoans: "Moje aktivne pozajmice",
  reserve: "Rezerviši",
  available: "Dostupno",
  unavailable: "Nedostupno",
  author: "Autor",
  publisher: "Izdavač",
  year: "Godina",
  language: "Jezik",
  pages: "Broj strana",
  description: "Opis",
  copies: "Primerci",
  backToSchool: "Nazad na sajt škole",
  privacy: "Politika privatnosti",
  contact: "Kontakt",
  workingHours: "Radno vreme",
  rules: "Pravila",
  allRightsReserved: "Sva prava zadržana",
  darkMode: "Tamni režim",
  lightMode: "Svetli režim",
  script: "Pismo",
  latin: "Latinica",
  cyrillic: "Ćirilica",
  librarianPanel: "Panel bibliotekara",
  adminPanel: "Administracija",
  help: "Pomoć",
  noResults: "Nema rezultata. Pokušaj sa drugačijom pretragom.",
  viewAll: "Pogledaj sve",
  due: "Rok vraćanja",
  overdue: "Kašnjenje",
  renew: "Produži",
  empty: "Ovde još nema podataka.",
  loading: "Učitava se...",
} as const;

export type TranslationKey = keyof typeof dictionary;

export function t(key: TranslationKey, script: Script = "latin"): string {
  return display(dictionary[key], script);
}

/** Ljudski čitljivi prevodi statusa iz baze (received, in_progress, ...). */
const statusDictionary: Record<string, string> = {
  received: "Primljen",
  approved: "Odobren",
  in_progress: "U obradi",
  resolved: "Rešen",
  rejected: "Odbijen",
  open: "Otvoren",
  closed: "Zatvoren",
  pending: "Na čekanju",
  available: "Dostupan",
  loaned: "Pozajmljen",
  reserved: "Rezervisan",
  waiting: "Čeka",
  fulfilled: "Ispunjen",
  cancelled: "Otkazan",
  expired: "Istekao",
  ready: "Spreman za preuzimanje",
  purchased: "Kupljeno",
  repair: "U popravci",
  lost: "Izgubljen",
  discarded: "Otpisan",
  active: "Aktivan",
  graduate: "Maturant",
  archived: "Arhiviran",
  anonymized: "Anonimizovan",
  withdrawn: "Povučen",
  student: "Učenik",
  teacher: "Nastavnik",
  librarian: "Bibliotekar",
  admin: "Administrator",
  access: "Pristup podacima",
  correction: "Ispravka",
  deletion: "Brisanje",
  restriction: "Ograničenje obrade",
  objection: "Prigovor",
};

export function statusLabel(status: string, script: Script = "latin"): string {
  return display(statusDictionary[status] ?? status, script);
}
