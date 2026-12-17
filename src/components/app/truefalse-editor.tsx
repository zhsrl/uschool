"use client";

import { useTranslations } from "next-intl";
import { Plus, Square, SquareCheck, X } from "lucide-react";
import { useState } from "react";
import { ExerciseEditor, type EditorProps } from "@/components/app/exercise-editor";
import { DragHandle, useSortable } from "@/components/app/sortable";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { newStatement, type Statement, type TrueFalseDraft } from "@/lib/exercise";

export function TrueFalseEditor({ initial, ...frame }: EditorProps<TrueFalseDraft>) {
  const [draft, setDraft] = useState(initial);
  const t = useTranslations("Editor");
  const tPlayer = useTranslations("Player");
  const setStatements = (change: (statements: Statement[]) => Statement[]) =>
    setDraft((current) => ({ ...current, statements: change(current.statements) }));
  const set = (id: string, patch: Partial<Statement>) =>
    setStatements((statements) => statements.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const { order, register, place, grab, nudge } = useSortable(
    draft.statements.map((s) => s.id),
    async (ids) => setStatements((statements) => [...statements].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))),
  );
  const byId = new Map(draft.statements.map((s) => [s.id, s]));

  return (
    <ExerciseEditor {...frame} draft={draft} onTitle={(title) => setDraft((current) => ({ ...current, title }))}>
      <ol className="flex flex-col gap-150">
        {order.map((id, i) => {
          const statement = byId.get(id);
          if (!statement) return null;
          const { offset, className } = place(i);
          return (
            <li
              key={id}
              ref={register(id)}
              data-drag-offset={offset ? "" : undefined}
              style={{ "--drag-y": `${offset}px` }}
              className={`flex items-start gap-100 rounded-300 bg-sunken p-200 ${className}`}
            >
              <DragHandle
                name={statement.text || t("statementN", { n: i + 1 })}
                disabled={order.length < 2}
                onPointerDown={(event) => grab(event, i)}
                onKeyDown={(event) => nudge(event, i)}
              />
              <div className="flex min-w-0 flex-1 flex-col items-center gap-150">
                <Input
                  data-center
                  aria-label={t("statementN", { n: i + 1 })}
                  placeholder={t("statement")}
                  maxLength={300}
                  value={statement.text}
                  onChange={(event) => set(id, { text: event.target.value })}
                />
                <div role="group" aria-label={t("correctFor", { n: i + 1 })} className="flex flex-wrap justify-center gap-100">
                  {[true, false].map((value) => {
                    const chosen = statement.answer === value;
                    const Box = chosen ? SquareCheck : Square;
                    return (
                      <button
                        key={String(value)}
                        type="button"
                        aria-pressed={chosen}
                        className={`flex h-500 min-w-800 cursor-pointer items-center justify-center gap-100 rounded-200 px-200 text-body-l inset-ring ${
                          chosen ? "bg-accent-subtle text-accent-text inset-ring-accent-text" : "bg-canvas text-text inset-ring-text-subtle hover:bg-hover"
                        }`}
                        onClick={() => set(id, { answer: value })}
                      >
                        <Box aria-hidden="true" className="size-250" />
                        {tPlayer(value ? "true" : "false")}
                      </button>
                    );
                  })}
                </div>
              </div>
              <IconButton
                label={t("deleteStatement", { n: i + 1 })}
                icon={<X />}
                size="s"
                tooltip={false}
                disabled={draft.statements.length < 2}
                onClick={() => setStatements((statements) => statements.filter((s) => s.id !== id))}
              />
            </li>
          );
        })}
      </ol>
      <div className="flex justify-center">
        <Button variant="ghost" iconStart={<Plus />} onClick={() => setStatements((statements) => [...statements, newStatement()])}>
          {t("addStatement")}
        </Button>
      </div>
    </ExerciseEditor>
  );
}
