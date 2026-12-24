import { useLocale, useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { AreaField } from "@/components/app/fields";
import { Section } from "@/components/app/section";
import { EmptyState } from "@/components/ui/empty-state";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { formatDay } from "@/lib/schedule";
import type { ActionResult } from "@/lib/types";

export type AcceptedAgreement = { id: string; user_id: string | null; student_name: string; version: number; accepted_at: string };
export type UnsignedStudent = { id: string; name: string; exempt: boolean };

/** Вкладка «Договор курса» в админке курса. */
export function CourseAgreement({
  slug,
  enabled,
  body,
  hasPro,
  canSeePlans,
  accepted,
  unsigned,
  save,
}: {
  slug: string;
  enabled: boolean;
  body: string;
  hasPro: boolean;
  /** Тариф меняет только админ. */
  canSeePlans: boolean;
  accepted: AcceptedAgreement[];
  /** Студенты с доступом к курсу, не принявшие договор. */
  unsigned: UnsignedStudent[];
  save: (form: FormData) => Promise<ActionResult>;
}) {
  const t = useTranslations("CourseAgreement");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  return (
    <>
      {hasPro ? (
        <Section title={t("title")} description={t("description")}>
          <ActionForm action={save}>
            <Switch name="enabled" label={t("require")} defaultChecked={enabled} />
            <AreaField
              label={t("text")}
              hint={t("hint")}
              name="body"
              defaultValue={body}
              rows={10}
              maxRows={24}
              maxLength={50000}
            />
            {enabled ? null : (
              <div className="flex flex-col gap-100">
                <h3 className="text-label-m text-text">{t("who")}</h3>
                <RadioGroup name="scope" defaultValue="new" aria-label={t("whoShort")}>
                  <Radio value="new" label={t("onlyNew")} description={t("onlyNewHint")} />
                  <Radio value="all" label={t("all")} description={t("allHint")} />
                </RadioGroup>
              </div>
            )}
            <SubmitButton>{tCommon("save")}</SubmitButton>
          </ActionForm>
        </Section>
      ) : (
        <Section title={t("section")}>
          <EmptyState
            size="s"
            title={t("proOnly")}
            description={t("proText")}
            icon={<Lock />}
            action={
              canSeePlans ? (
                <Link href={`/${slug}/admin?tab=plan`} className="text-label-m underline">
                  {t("seePlans")}
                </Link>
              ) : undefined
            }
          />
        </Section>
      )}

      <Section title={t("accepted")}>
        {accepted.length ? (
          <ul className="flex flex-col gap-100">
            {accepted.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-150 rounded-300 bg-sunken p-150">
                <span className="w-full min-w-0 text-body-m wrap-break-word bp-100:w-auto bp-100:flex-1">{item.student_name}</span>
                <span className="text-body-s text-text-muted">
                  {t("version", { date: formatDay(item.accepted_at, locale), version: item.version })}
                </span>
                <Link href={`/${slug}/agreement/${item.id}`} className="text-label-m underline">
                  {t("open")}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-m text-text-muted">{t("nobody")}</p>
        )}
      </Section>

      {hasPro && enabled && unsigned.length ? (
        <Section title={t("without")}>
          <ul className="flex flex-col gap-100">
            {unsigned.map((student) => (
              <li key={student.id} className="flex flex-wrap items-center gap-150 rounded-300 bg-sunken p-150">
                <span className="w-full min-w-0 text-body-m wrap-break-word bp-100:w-auto bp-100:flex-1">{student.name}</span>
                <span className="text-body-s text-text-muted">{student.exempt ? t("exempt") : t("notYet")}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}
