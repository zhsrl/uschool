"use client";

import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { ExerciseEditor, type EditorProps } from "@/components/app/exercise-editor";
import { DragHandle, useSortable } from "@/components/app/sortable";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { newOption, newQuestion, type QuizDraft, type QuizOption, type QuizQuestion } from "@/lib/exercise";

/** Переставляет элементы в порядке ids после перетаскивания. */
const sorted = <T extends { id: string }>(list: T[], ids: string[]) =>
  [...list].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

export function QuizEditor({ initial, ...frame }: EditorProps<QuizDraft>) {
  const [draft, setDraft] = useState(initial);
  const t = useTranslations("Editor");

  const setQuestions = (change: (questions: QuizQuestion[]) => QuizQuestion[]) =>
    setDraft((current) => ({ ...current, questions: change(current.questions) }));
  const setQuestion = (id: string, change: (question: QuizQuestion) => QuizQuestion) =>
    setQuestions((questions) => questions.map((q) => (q.id === id ? change(q) : q)));

  const { order, register, place, grab, nudge } = useSortable(
    draft.questions.map((q) => q.id),
    async (ids) => setQuestions((questions) => sorted(questions, ids)),
  );
  const byId = new Map(draft.questions.map((q) => [q.id, q]));

  return (
    <ExerciseEditor {...frame} draft={draft} onTitle={(title) => setDraft((current) => ({ ...current, title }))}>
        <ol className="flex flex-col gap-300">
          {order.map((id, i) => {
            const question = byId.get(id);
            if (!question) return null;
            const { offset, className } = place(i);
            return (
              <li
                key={id}
                ref={register(id)}
                data-drag-offset={offset ? "" : undefined}
                style={{ "--drag-y": `${offset}px` }}
                className={`flex gap-100 rounded-300 bg-island ${className}`}
              >
                <DragHandle
                  name={question.text || t("questionN", { n: i + 1 })}
                  disabled={order.length < 2}
                  onPointerDown={(event) => grab(event, i)}
                  onKeyDown={(event) => nudge(event, i)}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-100">
                  <div className="flex items-center gap-100">
                    <div className="min-w-0 flex-1">
                      <Input
                        aria-label={t("questionN", { n: i + 1 })}
                        placeholder={t("questionN", { n: i + 1 })}
                        value={question.text}
                        onChange={(event) => setQuestion(id, (q) => ({ ...q, text: event.target.value }))}
                      />
                    </div>
                    <IconButton
                      label={t("deleteQuestion", { n: i + 1 })}
                      icon={<X />}
                      size="s"
                      tooltip={false}
                      disabled={draft.questions.length < 2}
                      onClick={() => setQuestions((questions) => questions.filter((q) => q.id !== id))}
                    />
                  </div>
                  <Options
                    options={question.options}
                    change={(next) => setQuestion(id, (q) => ({ ...q, options: next(q.options) }))}
                  />
                </div>
              </li>
            );
          })}
        </ol>
        <div className="flex justify-center">
          <Button variant="ghost" iconStart={<Plus />} onClick={() => setQuestions((questions) => [...questions, newQuestion()])}>
            {t("addQuestion")}
          </Button>
        </div>
    </ExerciseEditor>
  );
}

function Options({
  options,
  change,
}: {
  options: QuizOption[];
  change: (next: (options: QuizOption[]) => QuizOption[]) => void;
}) {
  const t = useTranslations("Editor");
  const { order, register, place, grab, nudge } = useSortable(
    options.map((o) => o.id),
    async (ids) => change((list) => sorted(list, ids)),
  );
  const byId = new Map(options.map((o) => [o.id, o]));
  const set = (id: string, patch: Partial<QuizOption>) => change((list) => list.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  return (
    <>
      <ul className="flex flex-col gap-100">
        {order.map((id, i) => {
          const option = byId.get(id);
          if (!option) return null;
          const { offset, className } = place(i);
          return (
            <li
              key={id}
              ref={register(id)}
              data-drag-offset={offset ? "" : undefined}
              style={{ "--drag-y": `${offset}px` }}
              className={`flex items-center gap-100 rounded-200 bg-island ${className}`}
            >
              <DragHandle
                name={option.text || t("answerN", { n: i + 1 })}
                disabled={order.length < 2}
                onPointerDown={(event) => grab(event, i)}
                onKeyDown={(event) => nudge(event, i)}
              />
              <Checkbox
                aria-label={t("answerCorrect", { n: i + 1 })}
                checked={option.correct}
                onCheckedChange={(checked) => set(id, { correct: checked === true })}
              />
              <div className="min-w-0 flex-1">
                <Input
                  aria-label={t("answerN", { n: i + 1 })}
                  placeholder={t("answerN", { n: i + 1 })}
                  value={option.text}
                  onChange={(event) => set(id, { text: event.target.value })}
                />
              </div>
              <IconButton
                label={t("deleteAnswer", { n: i + 1 })}
                icon={<X />}
                size="s"
                tooltip={false}
                disabled={options.length < 3}
                onClick={() => change((list) => list.filter((o) => o.id !== id))}
              />
            </li>
          );
        })}
      </ul>
      <div>
        <Button variant="ghost" size="s" iconStart={<Plus />} onClick={() => change((list) => [...list, newOption()])}>
          {t("addAnswer")}
        </Button>
      </div>
    </>
  );
}
