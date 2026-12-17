"use client";

import { useTranslations } from "next-intl";
import { Check, GripVertical, X } from "lucide-react";
import { Fragment, useRef, useState, useTransition } from "react";
import { placeTile, type Slots, useTileDrag } from "@/components/app/use-tile-drag";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { GapResult, Gaps } from "@/lib/exercise";

type Submit = (answer: string[]) => Promise<{ results: GapResult[] } | { error: string }>;

const chip = "inline-flex min-h-500 max-w-full items-center gap-050 rounded-200 px-150 text-body-l";

export function GapsPlayer({
  parts,
  options,
  result,
  preview,
  submit,
}: {
  parts: Gaps["parts"];
  options: Gaps["options"];
  result: Gaps["result"];
  /** Админ проверяет упражнение: результат не сохраняется. */
  preview: boolean;
  submit: Submit;
}) {
  const count = parts.length - 1;
  const empty = () => Array.from({ length: count }, (): number | null => null);
  const [slots, setSlots] = useState<Slots>(empty);
  const [checked, setChecked] = useState<GapResult[] | null>(result);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const t = useTranslations("Player");
  const area = useRef<HTMLDivElement>(null);
  const { grab, dragging, dragged, offset } = useTileDrag<number>(area, (tile, drop) =>
    move(tile, drop === "pool" ? "pool" : Number(drop)),
  );

  const score = checked?.filter((r) => r.ok).length ?? 0;

  function move(tile: number, to: number | "pool") {
    setSelected(null);
    setError(undefined);
    setSlots((all) => placeTile(all, tile, to));
  }

  function check() {
    setSelected(null);
    setError(undefined);
    start(async () => {
      const response = await submit(slots.map((tile) => options[tile!]));
      if ("error" in response) return setError(response.error);
      setChecked(response.results);
    });
  }

  /** gap — в каком пропуске плитка сейчас; без него плитка лежит в общем списке. */
  function word(tile: number, gap?: number) {
    return (
      <button
        key={tile}
        type="button"
        disabled={pending}
        aria-pressed={selected === tile}
        data-tile-drag={dragging === tile ? "" : undefined}
        style={{ "--drag-x": `${offset.x}px`, "--drag-y": `${offset.y}px` }}
        className={`${chip} cursor-grab touch-none inset-ring active:cursor-grabbing ${
          selected === tile ? "bg-accent-subtle text-accent-text inset-ring-accent-text" : "bg-canvas text-text inset-ring-text-subtle"
        }`}
        onPointerDown={(event) => (pending ? undefined : grab(event, tile))}
        onClick={() => {
          if (dragged()) return;
          // Выбрано другое слово — нажатие по занятому пропуску ставит его сюда.
          if (selected !== null && selected !== tile && gap !== undefined) move(selected, gap);
          else if (gap !== undefined) move(tile, "pool");
          else setSelected(selected === tile ? null : tile);
        }}
      >
        <GripVertical aria-hidden="true" className="size-200 shrink-0 text-text-muted" />
        {options[tile]}
      </button>
    );
  }

  function gap(i: number) {
    if (checked) {
      const answer = checked[i];
      return (
        <span
          className={`${chip} mx-050 my-050 align-middle ${
            answer?.ok ? "bg-accent-subtle text-accent-text" : "bg-canvas text-error inset-ring inset-ring-error"
          }`}
        >
          {answer?.ok ? <Check aria-label={t("right")} className="size-200 shrink-0" /> : <X aria-label={t("wrong")} className="size-200 shrink-0" />}
          {answer?.given}
        </span>
      );
    }
    const tile = slots[i];
    return (
      <span data-drop={i} className="mx-050 my-050 inline-flex align-middle">
        {tile === null ? (
          <button
            type="button"
            aria-label={t("gap", { n: i + 1 })}
            disabled={pending}
            className={`h-500 w-800 rounded-200 bg-sunken inset-ring ${
              selected === null ? "inset-ring-text-subtle" : "cursor-pointer inset-ring-accent-text hover:bg-hover"
            }`}
            onClick={() => (selected === null ? undefined : move(selected, i))}
          />
        ) : (
          word(tile, i)
        )}
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-150">
      {checked ? (
        <Card>
          <Alert tone={score === count ? "success" : "neutral"} title={t("score", { score, max: checked.length })}>
            {preview ? t("preview") : t("sent")}
          </Alert>
          {preview ? (
            <div>
              <Button variant="secondary" onClick={() => { setSlots(empty()); setChecked(null); }}>{t("again")}</Button>
            </div>
          ) : null}
        </Card>
      ) : (
        <p className="text-body-s text-text-muted">
          {t("gapsHelp")}
        </p>
      )}

      <Card>
        <div ref={area} className="flex flex-col gap-200">
          {checked ? null : (
            <div data-drop="pool" aria-label={t("words")} role="group" className="flex min-h-800 flex-wrap items-center gap-100 rounded-300 bg-sunken p-200">
              {options.map((_, tile) => (slots.includes(tile) ? null : word(tile)))}
              {slots.includes(null) ? null : <span className="text-body-s text-text-muted">{t("allPlaced")}</span>}
            </div>
          )}

          <div className="text-body-l wrap-break-word whitespace-pre-wrap text-text">
            {parts.map((part, i) => (
              <Fragment key={i}>
                {part}
                {i < count ? gap(i) : null}
              </Fragment>
            ))}
          </div>

          {error ? <Alert tone="error" title={error} /> : null}
          {checked ? null : (
            <div>
              <Button disabled={slots.includes(null)} loading={pending} onClick={check}>
                {t("check")}
              </Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
