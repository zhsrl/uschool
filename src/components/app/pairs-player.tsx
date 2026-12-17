"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Pairs } from "@/lib/exercise";

type Submit = (pairId: string, answer: string) => Promise<{ ok: boolean } | { error: string }>;
type Solved = { right: string; first: boolean };

const cell = "flex min-h-500 min-w-0 flex-1 items-center justify-center rounded-200 px-150 py-100 text-center text-body-l wrap-break-word";

export function PairsPlayer({
  pairs,
  options,
  preview,
  submit,
}: {
  pairs: Pairs["pairs"];
  options: string[];
  /** Админ проверяет упражнение: результат не сохраняется. */
  preview: boolean;
  submit: Submit;
}) {
  const [solved, setSolved] = useState(
    () => new Map<string, Solved>(pairs.flatMap((p) => (p.result?.right != null ? [[p.id, { right: p.result.right, first: p.result.ok }]] : []))),
  );
  /** Пары, где уже был неверный выбор: балл за них не даётся. */
  const [missed, setMissed] = useState(() => new Set(pairs.filter((p) => p.result && !p.result.ok).map((p) => p.id)));
  const [left, setLeft] = useState<string | null>(null);
  const [right, setRight] = useState<number | null>(null);
  const [wrong, setWrong] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const t = useTranslations("Player");

  // Подобранные правые слова убираем по одному: одинаковые слова могут повторяться.
  const used = [...solved.values()].map((s) => s.right);
  const free = options.map((word, i) => ({ word, i })).filter(({ word }) => {
    const at = used.indexOf(word);
    if (at < 0) return true;
    used.splice(at, 1);
    return false;
  });
  const open = pairs.filter((p) => !solved.has(p.id));
  const score = [...solved.values()].filter((s) => s.first).length;

  function choose(nextLeft: string | null, nextRight: number | null) {
    setLeft(nextLeft);
    setRight(nextRight);
    setWrong(false);
    setError(undefined);
    if (nextLeft === null || nextRight === null) return;
    const answer = options[nextRight];
    start(async () => {
      const response = await submit(nextLeft, answer);
      if ("error" in response) setError(response.error);
      else if (response.ok) {
        setSolved((all) => new Map(all).set(nextLeft, { right: answer, first: !missed.has(nextLeft) }));
      } else {
        setMissed((all) => new Set(all).add(nextLeft));
        setWrong(true);
        return;
      }
      setLeft(null);
      setRight(null);
    });
  }

  const choice = (selected: boolean) =>
    `${cell} cursor-pointer text-text inset-ring ${
      selected
        ? wrong
          ? "bg-canvas inset-ring-error"
          : "bg-accent-subtle inset-ring-accent-text"
        : "bg-canvas inset-ring-text-subtle hover:bg-hover"
    }`;

  return (
    <div className="flex flex-col gap-150">
      {open.length === 0 ? (
        <Card>
          <Alert tone={score === pairs.length ? "success" : "neutral"} title={t("score", { score, max: pairs.length })}>
            {preview ? t("preview") : t("sent")}
          </Alert>
          {preview ? (
            <div>
              <Button variant="secondary" onClick={() => { setSolved(new Map()); setMissed(new Set()); }}>{t("again")}</Button>
            </div>
          ) : null}
        </Card>
      ) : (
        <p className="text-body-s text-text-muted">
          {t("pairsHelp")}
        </p>
      )}

      <Card>
        {open.length ? (
          <div className="grid grid-cols-2 items-start gap-x-300">
            <ul aria-label={t("leftWords")} className="flex flex-col gap-100">
              {open.map((pair) => (
                <li key={pair.id} className="flex">
                  <button
                    type="button"
                    disabled={pending}
                    aria-pressed={left === pair.id}
                    className={choice(left === pair.id)}
                    onClick={() => choose(left === pair.id && !wrong ? null : pair.id, wrong ? null : right)}
                  >
                    {pair.left}
                  </button>
                </li>
              ))}
            </ul>
            <ul aria-label={t("rightWords")} className="flex flex-col gap-100">
              {free.map(({ word, i }) => (
                <li key={i} className="flex">
                  <button
                    type="button"
                    disabled={pending}
                    aria-pressed={right === i}
                    className={choice(right === i)}
                    onClick={() => choose(wrong ? null : left, right === i && !wrong ? null : i)}
                  >
                    {word}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {wrong ? <p role="status" className="text-center text-label-m text-error">{t("noMatch")}</p> : null}
        {error ? <Alert tone="error" title={error} /> : null}

        {solved.size ? (
          <ul aria-label={t("solvedPairs")} className="flex flex-col gap-100">
            {pairs.filter((p) => solved.has(p.id)).map((pair) => (
              <li key={pair.id} className="flex items-stretch">
                <span className={`${cell} bg-accent-subtle text-accent-text`}>{pair.left}</span>
                <span aria-hidden="true" className="w-300 shrink-0 self-center border-t border-accent-text" />
                <span className={`${cell} bg-accent-subtle text-accent-text`}>{solved.get(pair.id)!.right}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </div>
  );
}
