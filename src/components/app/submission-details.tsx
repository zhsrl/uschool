import { ColumnsDetails, GapsDetails, PairsDetails, QuizDetails, SentencesDetails, TrueFalseDetails, WordsDetails } from "@/components/app/exercise-answers";
import { EssayGrade } from "@/components/app/essay-grade";
import type { ColumnsReview, EssayReview, ExerciseType, GapsReview, PairsReview, QuizReview, SentencesReview, TrueFalseReview, WordsReview } from "@/lib/exercise";
import type { ActionResult } from "@/lib/types";

/** Что ответил студент: по типу упражнения; у сочинения — ещё и форма оценки. */
export function SubmissionDetails({
  type,
  review,
  score,
  content,
  grade,
}: {
  type: ExerciseType;
  review: unknown;
  score: number | null;
  /** Содержимое упражнения: нужно только «пропускам», чтобы вставить ответы в текст. */
  content?: { parts?: string[]; gaps?: string[] };
  grade: (score: number, comment: string) => Promise<ActionResult>;
}) {
  if (type === "words") return <WordsDetails review={review as WordsReview} />;
  if (type === "sentences") return <SentencesDetails review={review as SentencesReview} />;
  if (type === "essay") {
    const [answer] = review as EssayReview;
    return <EssayGrade text={answer?.text ?? ""} comment={answer?.comment ?? ""} score={score} save={grade} />;
  }
  if (type === "truefalse") return <TrueFalseDetails review={review as TrueFalseReview} />;
  if (type === "gaps") return <GapsDetails review={review as GapsReview} parts={content?.parts} gaps={content?.gaps} />;
  if (type === "columns") return <ColumnsDetails review={review as ColumnsReview} />;
  if (type === "pairs") return <PairsDetails review={review as PairsReview} />;
  return <QuizDetails review={review as QuizReview} />;
}
