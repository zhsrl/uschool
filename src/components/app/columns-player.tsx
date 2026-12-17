"use client";

import { useTranslations } from "next-intl";
import { ArrowDownToLine, Check, GripVertical, X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { useTileDrag } from "@/components/app/use-tile-drag";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ColumnResult, Columns } from "@/lib/exercise";

type Submit = (answer: Record<string, string>) => Promise<{ results: ColumnResult[] } | { error: string }>;

const chip = "flex min-h-500 max-w-full items-center gap-050 rounded-200 px-150 py-050 text-body-l wrap-break-word";

export function ColumnsPlayer({
  columns,
  words,
  preview,
  submit,
}: {
  columns: Columns["columns"];
  words: Columns["words"];
  /** Админ проверяет упражнение: результат не сохраняется. */
  preview: boolean;
  submit: Submit;
}) {
  /** Слово → колонка, куда его положили. */
  const [placed, setPlaced] = useState(
    () => new Map(words.flatMap((w) => (w.result?.column ? [[w.id, w.result.column] as const] : []))),
  );
  /** Отметки после проверки; null — ещё не проверено. */
  const [checked, setChecked] = useState<Map<string, boolean> | null>(() =>
    words.some((w) => w.result) ? new Map(words.map((w) => [w.id, w.result?.ok ?? false])) : null,
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const t = useTranslations("Player");
  const area = useRef<HTMLDivElement>(null);
  const { grab, dragging, dragged, offset } = useTileDrag<string>(area, move);

  const locked = pending || checked !== null;
  const pool = words.filter((w) => !placed.has(w.id));
  const score = checked ? [...checked.values()].filter(Boolean).length : 0;

  /** to — id колонки или "pool". */
  function move(wordId: string, to: string) {
    setSelected(null);
    setError(undefined);
    setPlaced((all) => {
      const next = new Map(all);
      if (to === "pool") next.delete(wordId);
      else next.set(wordId, to);
      return next;
    });
  }

  function check() {
    setSelected(null);
    setError(undefined);
    start(async () => {
      const response = await submit(Object.fromEntries(placed));
      if ("error" in response) return setError(response.error);
      setPlaced(new Map(response.results.flatMap((r) => (r.column ? [[r.id, r.column] as const] : []))));
      setChecked(new Map(response.results.map((r) => [r.id, r.ok])));
    });
  }

  /** column — где слово лежит сейчас; нажатие на выбранное слово в колонке возвращает его в список. */
  function tile(word: Columns["words"][number], column?: string) {
    const ok = checked?.get(word.id);
    if (checked) {
      return (
        <span
          key={word.id}
          className={`${chip} ${ok ? "bg-accent-subtle text-accent-text" : "bg-canvas text-error inset-ring inset-ring-error"}`}
        >
          {ok ? <Check aria-label={t("right")} className="size-200 shrink-0" /> : <X aria-label={t("wrong")} className="size-200 shrink-0" />}
          {word.text}
        </span>
      );
    }
    return (
      <button
        key={word.id}
        type="button"
        disabled={pending}
        aria-pressed={selected === word.id}
        data-tile-drag={dragging === word.id ? "" : undefined}
        style={{ "--drag-x": `${offset.x}px`, "--drag-y": `${offset.y}px` }}
        className={`${chip} cursor-grab touch-none inset-ring active:cursor-grabbing ${
          selected === word.id ? "bg-accent-subtle text-accent-text inset-ring-accent-text" : "bg-canvas text-text inset-ring-text-subtle"
        }`}
        onPointerDown={(event) => (locked ? undefined : grab(event, word.id))}
        onClick={(event) => {
          event.stopPropagation();
          if (dragged()) return;
          // Выбрано другое слово — нажатие по этому означает «положить сюда же».
          if (selected && selected !== word.id && column) move(selected, column);
          else if (column) move(word.id, "pool");
          else setSelected(selected === word.id ? null : word.id);
        }}
      >
        <GripVertical aria-hidden="true" className="size-200 shrink-0 text-text-muted" />
        {word.text}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-150">
      {checked ? (
        <Card>
          <Alert tone={score === words.length ? "success" : "neutral"} title={t("score", { score, max: words.length })}>
            {preview ? t("preview") : t("sent")}
          </Alert>
          {preview ? (
            <div>
              <Button variant="secondary" onClick={() => { setPlaced(new Map()); setChecked(null); }}>{t("again")}</Button>
            </div>
          ) : null}
        </Card>
      ) : (
        <p className="text-body-s text-text-muted">
          {t("columnsHelp")}
        </p>
      )}

      <Card>
        <div ref={area} className="flex flex-col gap-200">
          {pool.length ? (
            <div data-drop="pool" aria-label={t("words")} role="group" className="flex min-h-800 flex-wrap items-center gap-100 rounded-300 bg-sunken p-200">
              {pool.map((word) => tile(word))}
            </div>
          ) : checked ? null : (
            <div data-drop="pool" className="flex min-h-800 items-center justify-center rounded-300 bg-sunken p-200 text-body-s text-text-muted">
              {t("allSorted")}
            </div>
          )}

          <div className="grid grid-cols-2 items-stretch gap-150">
            {columns.map((column) => {
              const inside = words.filter((w) => placed.get(w.id) === column.id);
              const put = () => (selected && !locked ? move(selected, column.id) : undefined);
              return (
                <div
                  key={column.id}
                  data-drop={column.id}
                  className={`flex min-h-800 min-w-0 flex-col items-center gap-150 rounded-300 p-150 inset-ring ${
                    selected ? "cursor-pointer inset-ring-accent-text hover:bg-hover" : "inset-ring-text-subtle"
                  }`}
                  onClick={put}
                >
                  {/* Кнопка для клавиатуры: нажатие всплывает до колонки. */}
                  <button type="button" disabled={locked} className="max-w-full text-center text-title-m wrap-break-word text-text">
                    {column.title}
                  </button>
                  {inside.length ? (
                    <div className="flex max-w-full flex-wrap justify-center gap-100">{inside.map((word) => tile(word, column.id))}</div>
                  ) : checked ? null : (
                    <div className="flex flex-col items-center gap-100 py-200 text-center text-body-s text-text-muted">
                      <ArrowDownToLine aria-hidden="true" className="size-250" />
                      {t("dropHere")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {error ? <Alert tone="error" title={error} /> : null}
          {checked ? null : (
            <div>
              <Button disabled={pool.length > 0} loading={pending} onClick={check}>
                {t("check")}
              </Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
