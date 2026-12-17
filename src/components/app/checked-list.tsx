"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Result = { ok: boolean };

/** Упражнение, где каждый пункт проверяется отдельно: общий счёт появляется, когда проверены все. */
export function CheckedList<Item extends { id: string; result: Result | null }>({
  items,
  preview,
  note,
  children,
}: {
  items: Item[];
  /** Админ проверяет упражнение: результат не сохраняется. */
  preview: boolean;
  note: string;
  children: (
    item: Item,
    counter: string,
    result: NonNullable<Item["result"]> | undefined,
    onResult: (result: NonNullable<Item["result"]>) => void,
  ) => ReactNode;
}) {
  const [results, setResults] = useState(() => new Map<string, NonNullable<Item["result"]>>(items.flatMap((item) => (item.result ? [[item.id, item.result]] : []))));
  const [round, setRound] = useState(0);
  const t = useTranslations("Player");
  const score = [...results.values()].filter((r) => r.ok).length;

  return (
    <div className="flex flex-col gap-150">
      {results.size === items.length ? (
        <Card>
          <Alert tone={score === items.length ? "success" : "neutral"} title={t("score", { score, max: items.length })}>
            {preview ? t("preview") : t("sent")}
          </Alert>
          {preview ? (
            <div>
              <Button variant="secondary" onClick={() => { setResults(new Map<string, NonNullable<Item["result"]>>()); setRound((n) => n + 1); }}>{t("again")}</Button>
            </div>
          ) : null}
        </Card>
      ) : preview ? null : (
        <p className="text-body-s text-text-muted">{note}</p>
      )}
      {items.map((item, i) => (
        <div key={`${item.id}-${round}`}>
          {children(item, `${i + 1} / ${items.length}`, results.get(item.id), (result) =>
            setResults((all) => new Map(all).set(item.id, result)),
          )}
        </div>
      ))}
    </div>
  );
}
