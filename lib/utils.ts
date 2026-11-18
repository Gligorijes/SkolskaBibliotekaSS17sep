import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Mapira grešku na korisniku razumljivu poruku na srpskom. */
export function userMessage(error: unknown): string {
  if (error instanceof Error) {
    // Ne izlažemo tehničke detalje korisniku.
    const status = (error as Error & { status?: number }).status;
    if (status && status >= 500) return "Došlo je do greške na serveru. Pokušaj ponovo.";
    return error.message;
  }
  return "Došlo je do neočekivane greške. Pokušaj ponovo.";
}
