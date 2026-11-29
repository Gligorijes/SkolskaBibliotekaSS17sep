import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { display, type Script } from "@/lib/translit";
import { SuggestionForm } from "@/components/suggestion-form";

export const metadata = pageMetadata("Predlog za nabavku");

export default async function SuggestionPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">{display("Predlog za nabavku knjige", script)}</h1>
      <p className="text-sm text-navy-600 dark:text-navy-300">
        {display("Predložite knjigu koju biste želeli u biblioteci. Bibliotekar će razmotriti predlog.", script)}
      </p>
      <SuggestionForm script={script} />
    </div>
  );
}

