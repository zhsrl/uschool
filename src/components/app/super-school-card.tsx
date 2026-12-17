import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { SchoolLogo } from "@/components/app/logo";
import { planText, schoolStatus } from "@/components/app/super-plan";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { PlatformSchool, School } from "@/lib/types";

/** Карточка школы в панели платформы. Вся карточка ведёт на страницу школы. */
export function SchoolCard({ school, logo, blocked }: { school: PlatformSchool; logo?: School; blocked: boolean }) {
  const t = useTranslations("Super");
  const locale = useLocale();
  const status = schoolStatus(school, blocked, t);
  const dark = logo?.logo_url ?? logo?.logo_short_url;
  const light = logo?.logo_light_url ?? logo?.logo_short_light_url;
  return (
    <Link href={`/super/schools/${school.id}`} className="group block h-full rounded-400">
      <Card className="flex h-full flex-col gap-200 p-200 transition duration-200 ease-100 group-hover:bg-sunken bp-200:p-300">
        <div className="flex items-center justify-between gap-150">
          <div className="flex h-500 min-w-0 items-center">
            {dark || light ? (
              <SchoolLogo school={{ name: school.name, logo_url: dark, logo_light_url: light }} />
            ) : (
              // Своего логотипа нет: первая буква названия, чтобы карточки различались.
              <span aria-hidden="true" className="flex size-500 items-center justify-center rounded-full bg-primary text-title-m text-on-primary">
                {school.name.trim().charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <div className="min-w-0">
          <h2 className="text-title-m wrap-break-word">{school.name}</h2>
          <p className="text-body-s wrap-break-word text-text-muted">/{school.slug}</p>
        </div>
        <dl className="mt-auto flex flex-col gap-100 text-body-m">
          {[
            [t("plan"), planText(school, t, locale)],
            [t("students"), school.students],
            [t("courses"), school.courses],
          ].map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-150">
              <dt className="text-text-muted">{label}</dt>
              <dd className="text-right tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </Link>
  );
}
