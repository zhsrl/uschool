"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { countWords, ESSAY_LIMIT, type EssayResult } from "@/lib/exercise";

export function EssayPlayer({
  prompt,
  result,
  preview,
  submit,
}: {
  prompt: string;
  result: EssayResult | null;
  /** Админ проверяет упражнение: текст не сохраняется. */
  preview: boolean;
  submit: (text: string) => Promise<{ result: EssayResult } | { error: string }>;
}) {
  const [value, setValue] = useState("");
  const [sent, setSent] = useState(result);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const t = useTranslations("Player");
  const shown = sent?.text ?? value;

  const counters = (
    <p className="flex gap-200 rounded-200 bg-sunken px-200 py-100 text-body-s text-text-muted">
      <span>{t("chars", { count: [...shown].length })}</span>
      <span>{t("wordsCount", { count: countWords(shown) })}</span>
    </p>
  );

  return (
    <div className="flex flex-col gap-150">
      {sent ? (
        <Card>
          {sent.score === null ? (
            <Alert tone="neutral" title={preview ? t("essayPreviewTitle") : t("essayPending")}>
              {preview ? t("essayPreview") : t("essayWait")}
            </Alert>
          ) : (
            <Alert tone={sent.score === sent.max ? "success" : "neutral"} title={t("score", { score: sent.score, max: sent.max })}>
              {sent.comment ? <span className="whitespace-pre-wrap wrap-break-word">{sent.comment}</span> : t("essayChecked")}
            </Alert>
          )}
          {preview ? (
            <div>
              <Button variant="secondary" onClick={() => setSent(null)}>{t("backToText")}</Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card>
        {prompt ? <p className="text-body-l wrap-break-word whitespace-pre-wrap text-text">{prompt}</p> : null}
        {counters}
        {sent ? (
          <p className="text-body-l wrap-break-word whitespace-pre-wrap text-text">{sent.text}</p>
        ) : (
          <>
            <Textarea
              aria-label={t("essayText")}
              placeholder={t("essayPlaceholder")}
              rows={8}
              maxRows={24}
              maxLength={ESSAY_LIMIT}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
            {error ? <Alert tone="error" title={error} /> : null}
            <div className="flex flex-wrap items-center gap-150">
              <Button
                disabled={!value.trim()}
                loading={pending}
                onClick={() =>
                  start(async () => {
                    setError(undefined);
                    const response = await submit(value);
                    if ("error" in response) setError(response.error);
                    else setSent(response.result);
                  })
                }
              >
                {t("sendReview")}
              </Button>
              {preview ? null : <p className="text-body-s text-text-muted">{t("sendOnce")}</p>}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
