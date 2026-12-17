import { ArrowLeftRight, CheckCheck, Columns3, ListChecks, NotebookPen, SpellCheck, TextCursorInput, WholeWord } from "lucide-react";
import type { ExerciseType } from "@/lib/exercise";

export const EXERCISE_ICONS = { quiz: ListChecks, words: SpellCheck, sentences: WholeWord, pairs: ArrowLeftRight, columns: Columns3, gaps: TextCursorInput, truefalse: CheckCheck, essay: NotebookPen } as const;

/** Квадрат с иконкой типа в виджете упражнения. */
export function ExerciseIcon({ type }: { type: ExerciseType }) {
  const Icon = EXERCISE_ICONS[type];
  return (
    <span aria-hidden="true" className="flex size-500 shrink-0 items-center justify-center rounded-200 bg-accent-subtle text-accent-text">
      <Icon className="size-250" />
    </span>
  );
}
