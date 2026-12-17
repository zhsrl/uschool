"use client";

import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type StatementResult, type TrueFalse } from "@/lib/exercise";

type Submit = (answer: Record<string, boolean>) => Promise<{ results: (StatementResult & { id: string })[] } | { error: string }>;

export function TrueFalsePlayer({
  statements,
  preview,
  submit,
}: {
  statements: TrueFalse["statements"];
  /** Админ проверяет упражнение: результат не сохраняется. */
  preview: boolean;
  submit: Submit;
}) {
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [checked, setChecked] = useState<Map<string, StatementResult> | null>(() =>
    statements.some((s) => s.result) ? new Map(statements.flatMap((s) => (s.result ? [[s.id, s.result] as const] : []))) : null,
  );
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const t = useTranslations("Player");
  const score = checked ? [...checked.values()].filter((r) => r.ok).length : 0;
  const complete = statements.every((s) => s.id in answers);

  return (
    <div className="flex flex-col gap-150">
      {checked ? (
        <Card>
          <Alert tone={score === checked.size ? "success" : "neutral"} title={t("score", { score, max: checked.size })}>
            {preview ? t("preview") : t("sent")}
          </Alert>
          {preview ? (
            <div>
              <Button variant="secondary" onClick={() => { setAnswers({}); setChecked(null); }}>{t("again")}</Button>
            </div>
          ) : null}
        </Card>
      ) : (
        <p className="text-body-s text-text-muted">{t("statementsHelp")}</p>
      )}

      {statements.map((statement, i) => {
        const result = checked?.get(statement.id);
        return (
          <Card key={statement.id}>
            <div className="flex flex-col items-center gap-200">
              <p className="self-start text-label-m text-text-muted">{`${i + 1} / ${statements.length}`}</p>
              <p className="text-center text-title-m wrap-break-word text-text">{statement.text}</p>
              <div role="group" aria-label={statement.text} className="flex flex-wrap justify-center gap-100">
                {[true, false].map((value) => {
                  const chosen = checked ? result?.given === value : answers[statement.id] === value;
                  const tone = !chosen
                    ? "bg-canvas text-text inset-ring-text-subtle"
                    : result && !result.ok
                      ? "bg-canvas text-error inset-ring-error"
                      : "bg-accent-subtle text-accent-text inset-ring-accent-text";
                  return (
                    <button
                      key={String(value)}
                      type="button"
                      aria-pressed={chosen}
                      disabled={pending || checked !== null}
                      className={`flex h-500 min-w-800 cursor-pointer items-center justify-center gap-100 rounded-200 px-200 text-body-l inset-ring disabled:cursor-default ${tone}`}
                      onClick={() => setAnswers((all) => ({ ...all, [statement.id]: value }))}
                    >
                      {chosen && result ? (
                        result.ok ? <Check aria-label={t("answerRight")} className="size-200" /> : <X aria-label={t("answerWrong")} className="size-200" />
                      ) : null}
                      {t(value ? "true" : "false")}
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>
        );
      })}

      {error ? <Alert tone="error" title={error} /> : null}
      {checked ? null : (
        <div>
          <Button
            disabled={!complete}
            loading={pending}
            onClick={() =>
              start(async () => {
                setError(undefined);
                const response = await submit(answers);
                if ("error" in response) setError(response.error);
                else setChecked(new Map(response.results.map((r) => [r.id, r])));
              })
            }
          >
            {t("check")}
          </Button>
        </div>
      )}
    </div>
  );
}
