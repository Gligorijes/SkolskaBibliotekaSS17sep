import type { Metadata } from "next";

/**
 * Zajednički metadata za stranice. Naslov se u root layout-u spaja sa imenom
 * biblioteke; opis je usklađen sa politikom privatnosti i lokalnim radom.
 */
export function pageMetadata(title: string, description?: string): Metadata {
  return {
    title,
    description:
      description ??
      "Školska biblioteka – pretraga fonda, pozajmice i rezervacije za učenike i nastavnike.",
  };
}
