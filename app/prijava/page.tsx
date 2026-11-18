import { cookies } from "next/headers";
import { display, type Script } from "@/lib/translit";
import { LoginForm } from "@/components/login-form";
import { getEnv } from "@/lib/env";

export const metadata = { title: "Prijava" };

const googleErrors: Record<string, string> = {
  google_domen: "Dozvoljeni su samo školski Google nalozi.",
  google_nalog: "Nalog sa tom adresom ne postoji u biblioteci.",
  google_state: "Prijava nije uspela. Pokušaj ponovo.",
  google_token: "Prijava nije uspela. Pokušaj ponovo.",
  google_greska: "Prijava nije uspela. Pokušaj ponovo.",
  google_nedostupno: "Google prijava trenutno nije dostupna.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const env = getEnv();
  const params = await searchParams;
  const error = params.error ? googleErrors[params.error] : undefined;
  // Dozvoli samo relativne putanje unutar sajta (ne //evil.com niti http://).
  const next = params.next?.startsWith("/") && !params.next.startsWith("//") && !params.next.includes("\\")
    ? params.next
    : undefined;

  return (
    <div className="mx-auto max-w-md py-8">
      <h1 className="mb-6 text-2xl font-bold">{display("Prijava u biblioteku", script)}</h1>
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {display(error, script)}
        </p>
      )}
      <LoginForm script={script} next={next} googleEnabled={Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)} />
      <p className="mt-4 text-center text-xs text-slate-500">
        {display("Pri prvoj prijavi na ručno kreiran nalog obavezna je promena lozinke.", script)}
      </p>
    </div>
  );
}
