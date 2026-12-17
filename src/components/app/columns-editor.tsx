"use client";

import { useTranslations } from "next-intl";
import { Plus, Trash2, X } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { ExerciseEditor, type EditorProps } from "@/components/app/exercise-editor";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { newColumn, newColumnWord, type Column, type ColumnsDraft } from "@/lib/exercise";

export function ColumnsEditor({ initial, ...frame }: EditorProps<ColumnsDraft>) {
  const [draft, setDraft] = useState(initial);
  const t = useTranslations("Editor");
  const setColumns = (change: (columns: Column[]) => Column[]) =>
    setDraft((current) => ({ ...current, columns: change(current.columns) }));
  const setColumn = (id: string, change: (column: Column) => Column) =>
    setColumns((columns) => columns.map((c) => (c.id === id ? change(c) : c)));

  function addWord(columnId: string, list: Element | null) {
    setColumn(columnId, (c) => ({ ...c, words: [...c.words, newColumnWord()] }));
    requestAnimationFrame(() => [...(list?.querySelectorAll<HTMLInputElement>("li input") ?? [])].at(-1)?.focus());
  }

  function enter(event: KeyboardEvent<HTMLInputElement>, columnId: string) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    addWord(columnId, event.currentTarget.closest("[data-column]"));
  }

  return (
    <ExerciseEditor {...frame} draft={draft} onTitle={(title) => setDraft((current) => ({ ...current, title }))}>
      <p className="text-body-s text-text-muted">
        {t("columnsHelp")}
      </p>
      <div className="grid items-stretch gap-150 bp-200:grid-cols-2">
        {draft.columns.map((column, i) => (
          <section key={column.id} data-column aria-label={t("columnN", { n: i + 1 })} className="relative flex flex-col gap-150 rounded-300 bg-sunken p-200">
            {/* Удаление колонки — круг на углу: его не спутать с крестиком у слова. */}
            {draft.columns.length > 2 ? (
              <IconButton
                className="absolute -top-100 -right-100 rounded-full bg-error-subtle text-error bp-200:rounded-full"
                label={t("deleteColumn", { n: i + 1 })}
                icon={<Trash2 />}
                size="s"
                tooltip={false}
                onClick={() => setColumns((columns) => columns.filter((c) => c.id !== column.id))}
              />
            ) : null}
            <Input
              data-center
              className="text-title-m bp-200:text-title-m"
              aria-label={t("columnNameN", { n: i + 1 })}
              placeholder={t("columnName")}
              maxLength={60}
              value={column.title}
              onChange={(event) => setColumn(column.id, (c) => ({ ...c, title: event.target.value }))}
            />
            <ul className="flex flex-wrap justify-center gap-100">
              {column.words.map((word, n) => (
                <li key={word.id} className="flex max-w-full items-center gap-050 rounded-200 bg-canvas pr-050 focus-within:outline-2 focus-within:outline-accent-text">
                  <input
                    data-fit
                    aria-label={t("columnWord", { column: i + 1, n: n + 1 })}
                    placeholder={t("word")}
                    maxLength={60}
                    size={Math.max(word.text.length, word.text ? 3 : 13)}
                    value={word.text}
                    className="h-500 max-w-full min-w-0 bg-transparent px-150 text-body-l text-text outline-none placeholder:text-text-subtle bp-200:text-body-m"
                    onChange={(event) =>
                      setColumn(column.id, (c) => ({
                        ...c,
                        words: c.words.map((w) => (w.id === word.id ? { ...w, text: event.target.value } : w)),
                      }))
                    }
                    onKeyDown={(event) => enter(event, column.id)}
                  />
                  <IconButton
                    label={t("deleteColumnWord", { n: n + 1, column: i + 1 })}
                    icon={<X />}
                    size="s"
                    tooltip={false}
                    onClick={() => setColumn(column.id, (c) => ({ ...c, words: c.words.filter((w) => w.id !== word.id) }))}
                  />
                </li>
              ))}
            </ul>
            <div className="flex justify-center">
              <IconButton
                label={t("addWordToColumn", { n: i + 1 })}
                icon={<Plus />}
                tooltip={false}
                onClick={(event) => addWord(column.id, event.currentTarget.closest("[data-column]"))}
              />
            </div>
          </section>
        ))}
        {draft.columns.length < 10 ? (
          <button
            type="button"
            className="flex min-h-800 cursor-pointer items-center justify-center gap-100 rounded-300 border border-dashed border-text-subtle p-200 text-label-m text-text-muted hover:bg-hover"
            onClick={() => setColumns((columns) => [...columns, newColumn()])}
          >
            <Plus aria-hidden="true" className="size-250" />
            {t("addColumn")}
          </button>
        ) : null}
      </div>
    </ExerciseEditor>
  );
}
