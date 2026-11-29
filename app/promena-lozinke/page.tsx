import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { display, type Script } from "@/lib/translit";
import { ResetPasswordForm, ChangePasswordForm } from "@/components/password-forms";

export const metadata = pageMetadata("Promena lozinke");

export default async function ChangePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const { token } = await searchParams;
  return (
    <div className="mx-auto max-w-md py-8">
      <h1 className="mb-5 text-2xl font-bold">
        {display(token ? "Postavljanje nove lozinke" : "Promena lozinke", script)}
      </h1>
      {token ? <ResetPasswordForm script={script} token={token} /> : <ChangePasswordForm script={script} />}
    </div>
  );
}

