import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { users, educationalProfiles } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { display, type Script } from "@/lib/translit";
import { UsersPanel } from "@/components/users-panel";

export const metadata = pageMetadata("Korisnici");

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const me = await getCurrentUser();
  if (!me || !can(me.role, "users:read:all")) {
    return <p className="card p-6">{display("Nemaš ovlašćenje za ovu stranicu.", script)}</p>;
  }
  const rows = await db
    .select({
      user: users,
      profile: { name: educationalProfiles.name },
    })
    .from(users)
    .leftJoin(educationalProfiles, eq(users.profileId, educationalProfiles.id))
    .orderBy(desc(users.createdAt))
    .limit(200);

  const countByRole = rows.reduce<Record<string, number>>((acc, r) => {
    acc[r.user.role] = (acc[r.user.role] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">{display("Upravljanje", script)}</p>
        <h1 className="page-title mt-1">{display("Korisnici", script)}</h1>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        {Object.entries(countByRole).map(([role, n]) => (
          <span key={role} className="badge badge-neutral">{display(role, script)}: {n}</span>
        ))}
      </div>
      <UsersPanel script={script} canManageStaff={false} />
      <div className="card divide-y divide-navy-100 dark:divide-navy-800">
        {rows.map(({ user, profile }) => (
          <div key={user.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
            <div className="min-w-0">
              <p className="font-medium text-navy-800 dark:text-navy-100">{user.firstName} {user.lastName}</p>
              <p className="text-xs text-navy-500 dark:text-navy-400">{user.email} · {user.memberNumber}</p>
            </div>
            <div className="text-xs text-navy-500 dark:text-navy-400">
              {user.grade ? `${user.grade}. ${display("razred", script)}` : ""} {user.department ?? ""} · {profile?.name ? display(profile.name, script) : ""}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}


