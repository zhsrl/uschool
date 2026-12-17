import { getTranslations } from "next-intl/server";
import { CreateSchoolDialog } from "@/components/app/super-controls";
import { SchoolCard } from "@/components/app/super-school-card";
import { PageHeader } from "@/components/patterns/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getPlatformSchools, getSchoolLogos } from "@/lib/super";

export default async function SuperPage() {
  const { schools, blocked } = await getPlatformSchools();
  const logos = await getSchoolLogos(schools.map((school) => school.slug));
  const t = await getTranslations("Super");
  return (
    <>
      <PageHeader
        title={t("schools")}
        description={t("total", { count: schools.length })}
        actions={<CreateSchoolDialog />}
      />
      {schools.length ? (
        <ul className="grid gap-150 bp-200:grid-cols-2 bp-400:grid-cols-3">
          {schools.map((school) => (
            <li key={school.id} className="min-w-0">
              <SchoolCard school={school} logo={logos.get(school.slug)} blocked={blocked.has(school.id)} />
            </li>
          ))}
        </ul>
      ) : (
        <Card className="p-200 bp-200:p-300">
          <EmptyState size="s" title={t("noSchools")} description={t("noSchoolsHint")} />
        </Card>
      )}
    </>
  );
}
