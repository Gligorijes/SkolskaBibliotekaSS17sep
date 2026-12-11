/**
 * Zod šeme za validaciju svih ulaza (klijent + server koriste iste šeme).
 */
import { z } from "zod";
import { passwordSchema } from "./password";

// Prijavna šema živi u zasebnom modulu da je klijentski bundle ne bi
// uvukao zajedno sa argon2/node:fs preko `./password`.
export { loginSchema } from "./login-schema";

export const forgotPasswordSchema = z.object({
  email: z.string().email("Unesi ispravnu email adresu.").max(320),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20),
  password: passwordSchema,
  confirmPassword: z.string(),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Lozinke se ne poklapaju.",
  path: ["confirmPassword"],
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
  // Obavezan kada je 2FA uključena (proverava se u ruti).
  totp: z.string().optional(),
});

export const bookSchema = z.object({
  title: z.string().min(1, "Naslov je obavezan.").max(400),
  subtitle: z.string().max(400).optional().nullable(),
  authors: z.array(z.string().min(1)).min(1, "Unesi bar jednog autora."),
  publisher: z.string().max(200).optional().nullable(),
  publishYear: z.number().int().min(1000).max(2200).optional().nullable(),
  isbn: z.string().max(32).optional().nullable(),
  udk: z.string().max(64).optional().nullable(),
  category: z.string().max(120).optional().nullable(),
  language: z.string().max(40).default("srpski"),
  pages: z.number().int().min(1).max(10000).optional().nullable(),
  description: z.string().max(5000).optional().nullable(),
  coverUrl: z.string().url().optional().nullable(),
  tags: z.array(z.string().max(80)).default([]),
});

export const copySchema = z.object({
  bookId: z.string().uuid(),
  inventoryNumber: z.string().min(1).max(64),
  barcode: z.string().min(1).max(64),
  status: z.enum(["available", "loaned", "reserved", "repair", "lost", "discarded"]).default("available"),
  note: z.string().max(1000).optional().nullable(),
});

export const catalogQuerySchema = z.object({
  q: z.string().max(200).optional(),
  category: z.string().max(120).optional(),
  author: z.string().max(120).optional(),
  language: z.string().max(40).optional(),
  yearFrom: z.coerce.number().int().optional(),
  yearTo: z.coerce.number().int().optional(),
  available: z.enum(["true", "false"]).optional(),
  reading: z.enum(["true", "false"]).optional(),
  sort: z.enum(["title", "year", "recent"]).default("recent"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createUserSchema = z.object({
  email: z.string().email().max(320),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  role: z.enum(["student", "teacher", "librarian", "admin"]),
  grade: z.number().int().min(1).max(4).optional().nullable(),
  department: z.string().max(40).optional().nullable(),
  profileId: z.string().uuid().optional().nullable(),
  forcePasswordChange: z.boolean().default(true),
});

// Šeme za promenu ličnih podataka žive u zasebnom modulu jer `validation.ts`
// uvozi argon2 (preko `password.ts`), koji ne sme u klijentski bundle.
export {
  profileChangeRequestSchema,
  profileRequestDecisionSchema,
  profileChangesSchema,
} from "./profile-change-schema";

export const suggestionSchema = z.object({
  title: z.string().min(1).max(400),
  author: z.string().max(300).optional().nullable(),
  isbn: z.string().max(32).optional().nullable(),
  note: z.string().max(2000).optional().nullable(),
});

export const reservationSchema = z.object({
  bookId: z.string().uuid(),
});

export const loanSchema = z.object({
  // QR članske karte nosi prefiks SB17SEP:, pa je potrebno više mesta;
  // servis ga uklanja pre upita u bazu.
  memberNumber: z.string().min(3).max(64),
  barcode: z.string().min(3).max(64),
  // Provera prisustva: kod samopozajmice obavezna potvrda da je član fizički
  // prisutan u biblioteci (šalje je klijent, server zahteva za self-checkout).
  presenceConfirmed: z.boolean().optional(),
});

export const settingsSchema = z.object({
  key: z.string().min(1).max(120),
  value: z.unknown(),
});
