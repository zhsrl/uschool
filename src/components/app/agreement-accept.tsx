"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { TextField } from "@/components/app/fields";
import { Section } from "@/components/app/section";
import { Checkbox } from "@/components/ui/checkbox";
import { fillAgreement } from "@/lib/agreement";
import type { ActionResult } from "@/lib/types";

/** Договор перед уроками: студент читает текст, вводит ФИО и принимает. */
export function AgreementAccept({
  body,
  school,
  course,
  date,
  defaultName,
  accept,
}: {
  body: string;
  school: string;
  course: string;
  date: string;
  defaultName: string;
  accept: (form: FormData) => Promise<ActionResult>;
}) {
  const [name, setName] = useState(defaultName);
  const t = useTranslations("Agreement");
  return (
    <Section title={t("title")} description={t("description")}>
      <div className="rounded-300 bg-sunken p-200">
        <p className="text-body-m wrap-break-word whitespace-pre-wrap">
          {fillAgreement(body, { school, course, date, name: name.trim() || "________" })}
        </p>
      </div>
      <ActionForm action={accept}>
        <TextField
          label={t("fullName")}
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          minLength={3}
          maxLength={120}
          required
        />
        <Checkbox name="agree" label={t("agree")} />
        <SubmitButton>{t("accept")}</SubmitButton>
      </ActionForm>
    </Section>
  );
}
