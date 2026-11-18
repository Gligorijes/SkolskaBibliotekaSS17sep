/**
 * Šeme za prijavu – bezbedne za klijentski bundle.
 * Ne smeju uvlačiti `lib/password.ts` (argon2 / node:fs).
 */
import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Unesi ispravnu email adresu.").max(320),
  password: z.string().min(1, "Unesi lozinku."),
  totp: z.string().regex(/^\d{6}$|^[A-Z0-9]{8}$/).optional(),
});
