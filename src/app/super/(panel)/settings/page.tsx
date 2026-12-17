import { LanguageSection } from "@/components/app/language-switch";
import { getTranslations } from "next-intl/server";
import { Section } from "@/components/app/section";
import { SuperPasswordForm } from "@/components/app/super-controls";
import { PageHeader } from "@/components/patterns/page-header";
import { requireSuper } from "@/lib/super";

export default async function SuperSettingsPage() {
  await requireSuper();
  const t = await getTranslations("Super");
  return (
    <>
      <PageHeader title={t("settings")} />
      <Section title={t("yourPassword")} description={t("min12")}>
        <SuperPasswordForm />
      </Section>
      <LanguageSection />
    </>
  );
}
