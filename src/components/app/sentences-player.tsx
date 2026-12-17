"use client";

import { useTranslations } from "next-intl";
import { GripVertical } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { CheckedList } from "@/components/app/checked-list";
import { placeTile, type Slots, useTileDrag } from "@/components/app/use-tile-drag";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { SentenceResult, Sentences } from "@/lib/exercise";

type Submit = (sentenceId: string, answer: string[]) => Promise<SentenceResult | { error: string }>;

export function SentencesPlayer({
  sentences,
  preview,
  submit,
}: {
  sentences: Sentences["sentences"];
  preview: boolean;
  submit: Submit;
}) {
  const t = useTranslations("Player");
  return (
    <CheckedList items={sentences} preview={preview} note={t("sentencesNote")}>
      {(sentence, counter, result, onResult) => (
        <SentenceCard sentence={sentence} counter={counter} result={result} submit={submit} onResult={onResult} />
      )}
    </CheckedList>
  );
}

const chip = "flex h-500 items-center gap-050 rounded-200 bg-canvas px-150 text-body-l text-text inset-ring inset-ring-text-subtle";

function SentenceCard({
  sentence,
  counter,
  result,
  submit,
  onResult,
}: {
  sentence: Sentences["sentences"][number];
  counter: string;
  result: SentenceResult | undefined;
  submit: Submit;
  onResult: (result: SentenceResult) => void;
}) {
  const { words } = sentence;
  const [slots, setSlots] = useState<Slots>(() => words.map(() => null));
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const card = useRef<HTMLDivElement>(null);
  const t = useTranslations("Player");
  const { grab, dragging, dragged, offset } = useTileDrag<number>(card, (tile, drop) =>
    setSlots((all) => placeTile(all, tile, drop === "pool" ? "pool" : Number(drop))),
  );

  /** Нажатие (и клавиатура): из списка — в первую свободную клетку, из клетки — назад. */
  function tap(tile: number) {
    if (dragged()) return;
    setSlots((all) => placeTile(all, tile, all.includes(tile) ? "pool" : all.indexOf(null)));
  }

  const word = (tile: number) => (
    <button
      key={tile}
      type="button"
      disabled={pending}
      data-tile-drag={dragging === tile ? "" : undefined}
      style={{ "--drag-x": `${offset.x}px`, "--drag-y": `${offset.y}px` }}
      className={`${chip} cursor-grab touch-none hover:bg-hover active:cursor-grabbing`}
      onPointerDown={(event) => (pending ? undefined : grab(event, tile))}
      onClick={() => tap(tile)}
    >
      <GripVertical aria-hidden="true" className="size-200 text-text-muted" />
      {words[tile]}
    </button>
  );

  const tone = result?.ok ? "bg-accent-subtle text-accent-text" : "bg-canvas text-error inset-ring inset-ring-error";

  return (
    <Card>
      <div ref={card} className="flex flex-col gap-200">
        <p className="text-label-m text-text-muted">{counter}</p>

        {result ? (
          <>
            <ol className="flex flex-wrap gap-100">
              {result.given.map((given, i) => (
                <li key={i} className={`flex h-500 items-center rounded-200 px-150 text-body-l ${tone}`}>
                  {given}
                </li>
              ))}
            </ol>
            <p role="status" className={`text-label-m ${result.ok ? "text-success" : "text-error"}`}>
              {result.ok ? t("right") : t("wrong")}
            </p>
          </>
        ) : (
          <>
            <div data-drop="pool" aria-label={t("words")} className="flex min-h-500 flex-wrap gap-100">
              {words.map((_, tile) => (slots.includes(tile) ? null : word(tile)))}
            </div>
            <hr className="border-t border-dashed border-text-subtle" />
            <ol aria-label={t("yourSentence")} className="flex flex-wrap gap-100">
              {slots.map((tile, i) => (
                <li
                  key={i}
                  data-drop={i}
                  className={`flex h-500 min-w-800 rounded-200 ${tile === null ? "bg-sunken inset-ring inset-ring-text-subtle" : ""}`}
                >
                  {tile === null ? null : word(tile)}
                </li>
              ))}
            </ol>
            {error ? <Alert tone="error" title={error} /> : null}
            <div>
              <Button
                disabled={slots.includes(null)}
                loading={pending}
                onClick={() =>
                  start(async () => {
                    setError(undefined);
                    const response = await submit(sentence.id, slots.map((tile) => words[tile!]));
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
      </div>
    </Card>
  );
}
