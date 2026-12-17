"use client";

import { useTranslations } from "next-intl";
import { Settings } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ConfirmButton } from "@/components/app/admin-controls";
import { EditDialog } from "@/components/app/edit-dialog";
import { AreaField, TextField } from "@/components/app/fields";
import { Alert } from "@/components/ui/alert";
import { IconButton } from "@/components/ui/icon-button";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { Select, SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { ActionResult } from "@/lib/types";

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

export type LessonSettingsValues = {
  title: string;
  description: string;
  published: boolean;
  /** Дата и время открытия в поясе школы; null — урок доступен сразу. */
  from: { date: string; time: string } | null;
};

/** Кнопка с шестерёнкой в шапке урока и её попап. */
export function LessonSettings({
  values,
  cover,
  save,
  remove,
}: {
  values: LessonSettingsValues;
  /** Загрузка обложки приходит с сервера и сохраняется сразу. */
  cover: ReactNode;
  save: (form: FormData) => Promise<ActionResult>;
  remove: () => Promise<ActionResult>;
}) {
  const t = useTranslations("Manage");
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton variant="secondary" label={t("lessonSettings")} icon={<Settings />} tooltip={false} onClick={() => setOpen(true)} />
      <EditDialog open={open} onClose={() => setOpen(false)} title={t("lessonSettings")} save={save}>
        <Fields values={values} cover={cover} remove={remove} />
      </EditDialog>
    </>
  );
}

/** Монтируется при открытии попапа, поэтому каждый раз начинает с сохранённых значений. */
function Fields({ values, cover, remove }: { values: LessonSettingsValues; cover: ReactNode; remove: () => Promise<ActionResult> }) {
  const t = useTranslations("Manage");
  const [availability, setAvailability] = useState(values.from ? "date" : "now");
  const [time, setTime] = useState(values.from?.time ?? "09:00");
  const times = TIMES.includes(time) ? TIMES : [time, ...TIMES];
  return (
    <>
      <TextField label={t("heading")} name="title" defaultValue={values.title} maxLength={160} required />
      <AreaField label={t("description")} optional name="description" defaultValue={values.description} rows={4} />
      <div className="flex flex-col gap-100">
        <h3 className="text-label-m text-text">{t("cover")}</h3>
        {cover}
      </div>
      <Switch
        name="published"
        label={t("published")}
        description={t("unpublished")}
        defaultChecked={values.published}
      />
      <RadioGroup label={t("when")} name="availability" value={availability} onValueChange={setAvailability}>
        <Radio value="now" label={t("now")} />
        <Radio value="date" label={t("fromDate")} description={t("fromDateHint")} />
      </RadioGroup>
      {availability === "date" ? (
        <div className="flex flex-col gap-100">
          <div className="flex gap-100">
            <TextField label={t("date")} type="date" name="date" defaultValue={values.from?.date} required />
            <div className="flex w-full flex-col gap-100">
              <span aria-hidden="true" className="text-label-m text-text">
                {t("time")}
              </span>
              <Select name="time" aria-label={t("openTime")} value={time} onValueChange={setTime}>
                {times.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </Select>
            </div>
          </div>
          <p className="text-body-s text-text-muted">{t("zone")}</p>
        </div>
      ) : null}
      <div className="flex flex-col gap-100">
        <h3 className="text-label-m text-text">{t("lessonDeletion")}</h3>
        <Alert
          tone="error"
          title={t("irreversible")}
          action={
            <ConfirmButton
              variant="secondary"
              label={t("deleteLesson")}
              title={t("deleteLessonTitle", { title: values.title })}
              description={t("deleteLessonText")}
              action={remove}
            />
          }
        >
          {t("deleteLessonShort")}
        </Alert>
      </div>
    </>
  );
}
