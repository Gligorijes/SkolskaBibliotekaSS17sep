import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import Link from "next/link";
import { display, type Script } from "@/lib/translit";
import { ForgotPasswordForm } from "@/components/password-forms";

export const metadata = pageMetadata("Zaboravljena lozinka");

export default async function ForgotPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  return (
    <div className="mx-auto max-w-md py-8">
      <h1 className="mb-2 text-2xl font-bold">{display("Zaboravljena lozinka", script)}</h1>
      <p className="mb-5 text-sm text-navy-500 dark:text-navy-400">
        {display("Poslaćemo link za promenu lozinke na vaš školski email. Link važi 1 sat.", script)}
      </p>
      <ForgotPasswordForm script={script} />
      <Link href="/prijava" className="mt-4 inline-block text-sm text-brand-700 hover:underline dark:text-brand-300">
        ← {display("Nazad na prijavu", script)}
      </Link>
    </div>
  );
}

