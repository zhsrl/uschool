import { UserCog } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/patterns/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { requireAdmin } from "@/lib/tenant";

export default async function TeamPage({ params }: PageProps<"/[school]/admin/team">) {
  const { school: slug } = await params;
  await requireAdmin(slug);
  const t = await getTranslations("TeamPage");

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <EmptyState size="s" title={t("emptyTitle")} description={t("emptyText")} icon={<UserCog />} />
    </>
  );
}
