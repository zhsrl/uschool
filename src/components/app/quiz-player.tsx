"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import type { Quiz, QuizAnswers, QuizResult } from "@/lib/exercise";

export function QuizPlayer({
  quiz,
  preview,
  submit,
}: {
  quiz: Quiz;
  /** Админ проверяет тест: результат не сохраняется. */
  preview: boolean;
  submit: (answers: QuizAnswers) => Promise<QuizResult | { error: string }>;
}) {
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [result, setResult] = useState(quiz.result);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const t = useTranslations("Player");
  const complete = quiz.questions.every((q) => answers[q.id]?.length);

  if (result) {
    return (
      <Card>
        <Alert
          tone={result.score === result.max ? "success" : "neutral"}
          title={t("score", { score: result.score, max: result.max })}
        >
          {preview ? t("preview") : t("sent")}
        </Alert>
        {preview ? (
          <div>
            <Button variant="secondary" onClick={() => { setResult(null); setAnswers({}); }}>{t("again")}</Button>
          </div>
        ) : null}
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-150">
      {quiz.questions.map((question, i) => {
        const chosen = answers[question.id] ?? [];
        const title = `${i + 1}. ${question.text}`;
        return (
          <Card key={question.id}>
            {question.multiple ? (
              <fieldset className="flex flex-col gap-100">
                <legend className="pb-100 text-label-m text-text">{title}</legend>
                <p className="text-body-s text-text-muted">{t("multiple")}</p>
                {question.options.map((option) => (
                  <Checkbox
                    key={option.id}
                    label={option.text}
                    checked={chosen.includes(option.id)}
                    onCheckedChange={(checked) =>
                      setAnswers((all) => {
                        const rest = (all[question.id] ?? []).filter((id) => id !== option.id);
                        return { ...all, [question.id]: checked === true ? [...rest, option.id] : rest };
                      })
                    }
                  />
                ))}
              </fieldset>
            ) : (
              <RadioGroup
                label={title}
                value={chosen[0] ?? ""}
                onValueChange={(value) => setAnswers((all) => ({ ...all, [question.id]: [value] }))}
              >
                {question.options.map((option) => (
                  <Radio key={option.id} value={option.id} label={option.text} />
                ))}
              </RadioGroup>
            )}
          </Card>
        );
      })}
      {error ? <Alert tone="error" title={error} /> : null}
      <div className="flex flex-wrap items-center gap-150">
        <Button
          disabled={!complete}
          loading={pending}
          onClick={() =>
            start(async () => {
              setError(undefined);
              const response = await submit(answers);
              if ("error" in response) setError(response.error);
              else setResult(response);
            })
          }
        >
          {t("submit")}
        </Button>
        {preview ? null : <p className="text-body-s text-text-muted">{t("once")}</p>}
      </div>
    </div>
  );
}
