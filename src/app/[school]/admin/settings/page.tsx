import { ChevronRight, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { LanguageSection } from "@/components/app/language-switch";
import { McpConnect } from "@/components/app/mcp-connect";
import { ThemeSection } from "@/components/app/theme-switch";
import { PageHeader } from "@/components/patterns/page-header";
import { requireStaff } from "@/lib/tenant";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountMenu");
  return { title: t("settings") };
}

/** Личные настройки сотрудника. Настройки самой школы («Школа») остаются у администратора. */
export default async function StaffSettingsPage({ params }: PageProps<"/[school]/admin/settings">) {
  const { school: slug } = await params;
  const { school } = await requireStaff(slug);
  const t = await getTranslations("AccountMenu");
  const tCommon = await getTranslations("Common");
  return (
    <>
      <PageHeader title={t("settings")} />
      <ThemeSection />
      <LanguageSection />
      <McpConnect schoolId={school.id} />
      <Link
        href={`/${slug}/set-password`}
        className="flex items-center gap-150 rounded-400 bg-island p-200 transition duration-200 ease-100 hover:bg-sunken bp-200:p-300"
      >
        <KeyRound aria-hidden="true" className="size-250 shrink-0" />
        <span className="min-w-0 flex-1 text-title-m">{tCommon("changePassword")}</span>
        <ChevronRight aria-hidden="true" className="size-250 shrink-0 text-text-muted" />
      </Link>
    </>
  );
}
