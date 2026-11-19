/**
 * Zod šeme za zahteve promene ličnih podataka.
 *
 * Namerno u zasebnom modulu: `lib/validation.ts` uvozi `password.ts` (argon2),
 * pa bi njegovo uvoženje iz klijentskih komponenti uvuklo node-only kod u bundle.
 */
import { z } from "zod";

/** Zahtev: šalju se sve vrednosti, a razlika se računa na serveru. */
export const profileChangeRequestSchema = z.object({
  firstName: z.string().trim().min(2, "Ime mora imati najmanje 2 znaka.").max(100),
  lastName: z.string().trim().min(2, "Prezime mora imati najmanje 2 znaka.").max(100),
  grade: z.union([z.number().int().min(1).max(4), z.null()]),
  department: z.string().trim().max(40).nullable(),
  note: z.string().trim().max(500).optional().default(""),
});

/** Odluka bibliotekara; `changes` se dodatno proverava pri odobrenju. */
export const profileRequestDecisionSchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  decisionNote: z.string().trim().max(500).optional().default(""),
});

/** Dozvoljena polja (email, članski broj i uloga se nikad ne menjaju ovim putem). */
export const profileChangesSchema = z.object({
  firstName: z.string().trim().min(2).max(100).optional(),
  lastName: z.string().trim().min(2).max(100).optional(),
  grade: z.union([z.number().int().min(1).max(4), z.null()]).optional(),
  department: z.string().trim().max(40).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Nema izmena za odobrenje.");
