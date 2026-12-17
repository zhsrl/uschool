"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { countWords } from "@/lib/exercise";
import type { ActionResult } from "@/lib/types";

/** Текст студента и оценка преподавателя: балл из 10 и комментарий. */
export function EssayGrade({
  text,
  comment,
  score,
  save,
}: {
  text: string;
  comment: string;
  score: number | null;
  save: (score: number, comment: string) => Promise<ActionResult>;
}) {
  const [points, setPoints] = useState(score === null ? "" : String(score));
  const [note, setNote] = useState(comment);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const t = useTranslations("EssayGrade");
  const valid = /^([0-9]|10)$/.test(points);

  return (
    <div className="flex w-full flex-col gap-150">
      <p className="text-body-s text-text-muted">{t("counts", { words: countWords(text), chars: [...text].length })}</p>
      <p className="rounded-200 bg-sunken p-200 text-body-l wrap-break-word whitespace-pre-wrap text-text">{text}</p>
      <div className="flex items-center gap-100">
        <div className="w-800">
          <Input
            data-center
            aria-label={t("points")}
            placeholder="—"
            inputMode="numeric"
            maxLength={2}
            value={points}
            onChange={(event) => setPoints(event.target.value.trim())}
          />
        </div>
        <span className="text-body-m text-text-muted">{t("outOf")}</span>
      </div>
      <Textarea
        aria-label={t("comment")}
        placeholder={t("commentPlaceholder")}
        maxLength={4000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      {error ? <Alert tone="error" title={error} /> : null}
      <div>
        <Button
          disabled={!valid}
          loading={pending}
          onClick={() =>
            start(async () => {
              setError(undefined);
              const result = await save(Number(points), note);
              if (result?.error) setError(result.error);
              else toast({ title: t("saved"), variant: "success" });
            })
          }
        >
          {t("save")}
        </Button>
      </div>
    </div>
  );
}
