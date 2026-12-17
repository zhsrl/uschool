"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { CheckedList } from "@/components/app/checked-list";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { WordResult, Words } from "@/lib/exercise";

type Submit = (wordId: string, answer: string) => Promise<WordResult | { error: string }>;

const tile = "flex size-500 shrink-0 items-center justify-center rounded-200 text-title-l";

export function WordsPlayer({ words, preview, submit }: { words: Words["words"]; preview: boolean; submit: Submit }) {
  const t = useTranslations("Player");
  return (
    <CheckedList items={words} preview={preview} note={t("wordsNote")}>
      {(word, counter, result, onResult) => (
        <WordCard word={word} counter={counter} result={result} submit={submit} onResult={onResult} />
      )}
    </CheckedList>
  );
}

function WordCard({
  word,
  counter,
  result,
  submit,
  onResult,
}: {
  word: Words["words"][number];
  counter: string;
  result: WordResult | undefined;
  submit: Submit;
  onResult: (result: WordResult) => void;
}) {
  /** Номера плиток в порядке, в котором их поставили. */
  const [picked, setPicked] = useState<number[]>([]);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const t = useTranslations("Player");
  const answer = result ? [...result.given] : picked.map((n) => word.letters[n]);
  const slotTone = result ? (result.ok ? "bg-accent-subtle text-accent-text" : "bg-canvas text-error inset-ring inset-ring-error") : "";

  return (
    <Card>
      <p className="text-label-m text-text-muted">{counter}</p>
      {word.hint ? <p className="text-center text-body-m">{word.hint}</p> : null}

      <div className="flex flex-wrap justify-center gap-100" aria-label={t("yourWord")}>
        {word.letters.map((_, slot) => {
          const letter = answer[slot];
          return letter && !result ? (
            <button
              key={slot}
              type="button"
              disabled={pending}
              aria-label={t("removeLetter", { letter })}
              className={`${tile} cursor-pointer bg-canvas text-text inset-ring inset-ring-text-subtle hover:bg-hover`}
              onClick={() => setPicked((all) => all.filter((_, n) => n !== slot))}
            >
              {letter}
            </button>
          ) : (
            <span key={slot} className={`${tile} ${slotTone || "bg-sunken inset-ring inset-ring-text-subtle"}`}>
              {letter}
            </span>
          );
        })}
      </div>

      {result ? (
        <p role="status" className={`text-center text-label-m ${result.ok ? "text-success" : "text-error"}`}>
          {result.ok ? t("right") : t("wrong")}
        </p>
      ) : (
        <>
          <hr className="border-t border-dashed border-text-subtle" />
          <div className="flex flex-wrap justify-center gap-100" aria-label={t("letters")}>
            {word.letters.map((letter, n) =>
              picked.includes(n) ? (
                <span key={n} className={`${tile} bg-sunken`} />
              ) : (
                <button
                  key={n}
                  type="button"
                  disabled={pending}
                  className={`${tile} cursor-pointer bg-canvas text-text inset-ring inset-ring-text-subtle hover:bg-hover`}
                  onClick={() => setPicked((all) => [...all, n])}
                >
                  {letter}
                </button>
              ),
            )}
          </div>
          {error ? <Alert tone="error" title={error} /> : null}
          <div className="flex justify-center">
            <Button
              disabled={picked.length < word.letters.length}
              loading={pending}
              onClick={() =>
                start(async () => {
                  setError(undefined);
                  const response = await submit(word.id, answer.join(""));
                  if ("error" in response) setError(response.error);
                  else onResult(response);
                })
              }
            >
              {t("check")}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
