import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { display, type Script } from "@/lib/translit";
import { ProfileRequestsManager } from "@/components/profile-requests-manager";

export const metadata = pageMetadata("Zahtevi za izmenu podataka");

export const dynamic = "force-dynamic";

export default async function ProfileRequestsPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();
  if (!user || (user.role !== "librarian" && user.role !== "admin")) {
    return (
      <section className="card p-8">
        <h1 className="page-title">{display("Pristup je dozvoljen samo bibliotekaru i administratoru.", script)}</h1>
        <p className="section-intro">
          {display("Vratite se na", script)}{" "}
          <Link href="/" className="link-brand">{display("početnu stranicu", script)}</Link>.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow flex items-center gap-2">
          <ClipboardCheck size={14} aria-hidden /> {display("Evidencija zahteva", script)}
        </p>
        <h1 className="page-title mt-2">{display("Zahtevi za izmenu podataka", script)}</h1>
        <p className="section-intro">
          {display("Izmenu ličnih podataka učenika i nastavnika odobrava bibliotekar. Svaka odluka se upisuje u audit log, a podaci se menjaju tek po odobrenju.", script)}
        </p>
      </div>

      <section className="card p-5 sm:p-6">
        <ProfileRequestsManager script={script} currentUserId={user.id} />
      </section>
    </div>
  );
}


