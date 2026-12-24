import { useLocale, useTranslations } from "next-intl";
import { Lock, RotateCw } from "lucide-react";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { ConfirmButton } from "@/components/app/admin-controls";
import { Certificate } from "@/components/app/certificate/certificate";
import { TextField } from "@/components/app/fields";
import { Section } from "@/components/app/section";
import { EmptyState } from "@/components/ui/empty-state";
import { Switch } from "@/components/ui/switch";
import { formatDay } from "@/lib/schedule";
import type { ActionResult, Course, School } from "@/lib/types";

export type IssuedCertificate = { id: string; student_name: string; issued_at: string };

/** Вкладка «Сертификат» в админке курса. */
export function CourseCertificate({
  slug,
  course,
  school,
  hasPro,
  canSeePlans,
  issued,
  save,
  reissue,
}: {
  slug: string;
  course: Course;
  school: School;
  hasPro: boolean;
  /** Тариф меняет только админ. */
  canSeePlans: boolean;
  issued: IssuedCertificate[];
  save: (form: FormData) => Promise<ActionResult>;
  reissue: (id: string) => () => Promise<ActionResult>;
}) {
  const t = useTranslations("CourseCertificate");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  if (!hasPro) {
    return (
      <Section title={t("title")}>
        <EmptyState
          size="s"
          title={t("proOnly")}
          description={t("proText")}
          icon={<Lock />}
          action={
            canSeePlans ? (
              <Link href={`/${slug}/admin?tab=plan`} className="text-label-m underline">
                {tCommon("seePlans")}
              </Link>
            ) : undefined
          }
        />
      </Section>
    );
  }
  return (
    <>
      <Section title={t("issuing")} description={t("issuingText")}>
        <ActionForm action={save}>
          <Switch name="enabled" label={t("issue")} defaultChecked={course.certificate_enabled} />
          <TextField label={t("director")} name="director" defaultValue={course.certificate_director} maxLength={120} />
          <SubmitButton>{tCommon("save")}</SubmitButton>
        </ActionForm>
      </Section>
      <Section
        title={t("sample")}
        collapsible
        description={school.logo_light_url ? undefined : t("noLogo")}
      >
        <div className="overflow-hidden rounded-200">
          <Certificate
            data={{
              studentName: t("sampleName"),
              courseTitle: course.title,
              language: course.language,
              director: course.certificate_director || t("sampleName"),
              issuedAt: new Date().toISOString(),
              school: { name: school.name, has_pro: true, logo_url: school.logo_light_url },
            }}
          />
        </div>
      </Section>
      <Section title={t("issued")} description={t("issuedText")}>
        {issued.length ? (
          <ul className="flex flex-col gap-100">
            {issued.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-150 rounded-300 bg-sunken p-150">
                <span className="min-w-0 flex-1 text-body-m wrap-break-word">{item.student_name}</span>
                <span className="text-body-s text-text-muted">{formatDay(item.issued_at, locale)}</span>
                <Link href={`/${slug}/certificate/${item.id}`} className="text-label-m underline">
                  {tCommon("open")}
                </Link>
                <ConfirmButton
                  variant="secondary"
                  label={t("reissue")}
                  icon={<RotateCw />}
                  title={t("reissueTitle", { name: item.student_name })}
                  description={t("reissueText")}
                  action={reissue(item.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-m text-text-muted">{t("nobody")}</p>
        )}
      </Section>
    </>
  );
}
