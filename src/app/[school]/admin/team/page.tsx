import { getTranslations } from "next-intl/server";
import { Team, type TeamMember } from "@/components/app/team";
import { PageHeader } from "@/components/patterns/page-header";
import { requireAdmin } from "@/lib/tenant";
import type { Membership } from "@/lib/types";

export default async function TeamPage({ params }: PageProps<"/[school]/admin/team">) {
  const { school: slug } = await params;
  const { school, supabase, user } = await requireAdmin(slug);
  const t = await getTranslations("TeamPage");

  const { data, error } = await supabase
    .from("school_memberships")
    .select("*")
    .eq("school_id", school.id)
    .in("role", ["admin", "staff"])
    .order("created_at");
  if (error) throw new Error(error.message);
  const rows = data as Membership[];
  const { data: profiles } = await supabase.from("profiles").select("id, email").in("id", rows.map((row) => row.user_id));
  const email = new Map((profiles ?? []).map((p) => [p.id, p.email as string]));
  const members: TeamMember[] = rows.map((row) => ({
    id: row.user_id,
    name: row.full_name,
    email: email.get(row.user_id) ?? "",
    role: row.role === "admin" ? "admin" : "staff",
    permissions: row.permissions,
    active: row.is_active,
  }));

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Team slug={slug} selfId={user.id} members={members} />
    </>
  );
}
