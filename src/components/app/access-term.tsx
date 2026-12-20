"use client";

import { useTranslations } from "next-intl";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectItem } from "@/components/ui/select";
import type { AccessTerm } from "@/lib/access";

export const FOREVER: AccessTerm = { kind: "forever" };

const keyOf = (term: AccessTerm) => (term.kind === "months" ? `m${term.months}` : term.kind);

/** Выбор срока доступа: бессрочно, 1 месяц, 3 месяца, 1 год или своя дата (доступ действует весь выбранный день). */
export function AccessTermPicker({
  value,
  onChange,
  label,
  hint,
  allowForever = true,
}: {
  value: AccessTerm;
  onChange: (term: AccessTerm) => void;
  label?: string;
  hint?: string;
  allowForever?: boolean;
}) {
  const t = useTranslations("AccessTerm");

  function select(key: string) {
    if (key === "forever") onChange(FOREVER);
    else if (key === "date") onChange({ kind: "date", date: value.kind === "date" ? value.date : "" });
    else onChange({ kind: "months", months: Number(key.slice(1)) as 1 | 3 | 12 });
  }

  return (
    <div className="flex flex-col gap-150">
      <FormField label={label ?? t("label")} hint={hint}>
        <Select value={keyOf(value)} onValueChange={select}>
          {allowForever ? <SelectItem value="forever">{t("forever")}</SelectItem> : null}
          <SelectItem value="m1">{t("month1")}</SelectItem>
          <SelectItem value="m3">{t("month3")}</SelectItem>
          <SelectItem value="m12">{t("year1")}</SelectItem>
          <SelectItem value="date">{t("pickDate")}</SelectItem>
        </Select>
      </FormField>
      {value.kind === "date" ? (
        <FormField label={t("date")} hint={t("dateHint")}>
          <Input type="date" value={value.date} onChange={(event) => onChange({ kind: "date", date: event.target.value })} />
        </FormField>
      ) : null}
    </div>
  );
}
