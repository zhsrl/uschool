import { LanguageSection } from "@/components/app/language-switch";
import { getTranslations } from "next-intl/server";
import { ChevronRight, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EditName } from "@/components/app/edit-name";
import { PageHeader } from "@/components/patterns/page-header";
import { Card } from "@/components/ui/card";
import { requireMember } from "@/lib/tenant";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Profile");
  return { title: t("title") };
}

export default async function ProfilePage({ params }: PageProps<"/[school]/profile">) {
  const { school: slug } = await params;
  const { user, membership } = await requireMember(slug, `/${slug}/profile`);
  const name = membership.full_name.trim();
  const t = await getTranslations("Profile");
  const tAuth = await getTranslations("Auth");
  const tCommon = await getTranslations("Common");
  const fields = [
    { label: t("name"), value: name || t("notSet"), action: <EditName slug={slug} name={name} /> },
    { label: tAuth("email"), value: user.email },
  ];
  return (
    <>
      <PageHeader title={t("title")} />
      <Card>
        <dl className="flex flex-col gap-200">
          {fields.map(({ label, value, action }) => (
            <div key={label} className="flex flex-col gap-050">
              <dt className="text-body-s text-text-muted">{label}</dt>
              <dd className="flex items-center gap-150 text-body-m text-text">
                <span className="min-w-0 wrap-break-word">{value}</span>
                {action}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
      <LanguageSection />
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
