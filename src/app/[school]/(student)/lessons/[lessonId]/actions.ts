"use server";

import { getTranslations } from "next-intl/server";
import type { QuizAnswers, QuizResult, SentenceResult, WordResult, ColumnResult, EssayResult, GapResult, StatementResult } from "@/lib/exercise";
import { invoke } from "@/lib/functions";
import { requireMember } from "@/lib/tenant";
import type { Playback } from "@/lib/types";

/** Источник видео уходит в браузер только по нажатию «Смотреть», в HTML страницы его нет. */
export async function getPlayback(slug: string, lessonId: string): Promise<Playback | { error: string }> {
  const { supabase } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);
  return invoke<Playback>(supabase, "lesson-media", { kind: "video", id: lessonId });
}

/** Прогресс студента. Кому и по какому уроку писать, проверяет функция track_lesson в базе. */
export async function trackLesson(
  slug: string,
  lessonId: string,
  progress: { position?: number; duration?: number; completed?: boolean } = {},
): Promise<{ error?: string }> {
  const { supabase } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);
  const t = await getTranslations("Lesson");
  const { error } = await supabase.rpc("track_lesson", {
    p_lesson: lessonId,
    p_position: progress.position === undefined ? null : Math.round(progress.position),
    p_duration: progress.duration === undefined ? null : Math.round(progress.duration),
    p_completed: progress.completed ?? false,
  });
  if (!error) return {};
  console.error("track_lesson:", error.code, error.message);
  return { error: t("progressFailed") };
}

/** Проверяет ответы база: правильные варианты в браузер не уходят. */
export async function submitQuiz(
  slug: string,
  lessonId: string,
  exerciseId: string,
  answers: QuizAnswers,
): Promise<QuizResult | { error: string }> {
  const { supabase } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);
  const t = await getTranslations("Lesson");
  const { data, error } = await supabase.rpc("submit_quiz", { p_exercise: exerciseId, p_answers: answers });
  if (error || !data) {
    if (error) console.error("submit_quiz:", error.code, error.message);
    return { error: t("answersFailed") };
  }
  return data as QuizResult;
}

export async function submitWord(
  slug: string,
  lessonId: string,
  exerciseId: string,
  wordId: string,
  answer: string,
): Promise<WordResult | { error: string }> {
  const { supabase } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);
  const t = await getTranslations("Lesson");
  const { data, error } = await supabase.rpc("submit_word", { p_exercise: exerciseId, p_word: wordId, p_answer: answer });
  if (error || !data) {
    if (error) console.error("submit_word:", error.code, error.message);
    return { error: t("wordFailed") };
  }
  return data as WordResult;
}

export async function submitSentence(
  slug: string,
  lessonId: string,
  exerciseId: string,
  sentenceId: string,
  answer: string[],
): Promise<SentenceResult | { error: string }> {
  const { supabase } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);
  const t = await getTranslations("Lesson");
  const { data, error } = await supabase.rpc("submit_sentence", { p_exercise: exerciseId, p_sentence: sentenceId, p_answer: answer });
  if (error || !data) {
    if (error) console.error("submit_sentence:", error.code, error.message);
    return { error: t("sentenceFailed") };
  }
  return data as SentenceResult;
}

export async function submitPair(
  slug: string,
  lessonId: string,
  exerciseId: string,
  pairId: string,
  answer: string,
): Promise<{ ok: boolean } | { error: string }> {
  const { supabase } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);
  const t = await getTranslations("Lesson");
  const { data, error } = await supabase.rpc("submit_pair", { p_exercise: exerciseId, p_pair: pairId, p_answer: answer });
  if (error || !data) {
    if (error) console.error("submit_pair:", error.code, error.message);
    return { error: t("pairFailed") };
  }
  return data as { ok: boolean };
}

export async function submitColumns(
  slug: string,
  lessonId: string,
  exerciseId: string,
  answer: Record<string, string>,
): Promise<{ results: ColumnResult[] } | { error: string }> {
  const { supabase } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);
  const t = await getTranslations("Lesson");
  const { data, error } = await supabase.rpc("submit_columns", { p_exercise: exerciseId, p_answer: answer });
  if (error || !data) {
    if (error) console.error("submit_columns:", error.code, error.message);
    return { error: t("answerFailed") };
  }
  return { results: data as ColumnResult[] };
}

export async function submitGaps(
  slug: string,
  lessonId: string,
  exerciseId: string,
  answer: string[],
): Promise<{ results: GapResult[] } | { error: string }> {
  const { supabase } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);
  const t = await getTranslations("Lesson");
  const { data, error } = await supabase.rpc("submit_gaps", { p_exercise: exerciseId, p_answer: answer });
  if (error || !data) {
    if (error) console.error("submit_gaps:", error.code, error.message);
    return { error: t("answerFailed") };
  }
  return { results: data as GapResult[] };
}

export async function submitTrueFalse(
  slug: string,
  lessonId: string,
  exerciseId: string,
  answer: Record<string, boolean>,
): Promise<{ results: (StatementResult & { id: string })[] } | { error: string }> {
  const { supabase } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);
  const t = await getTranslations("Lesson");
  const { data, error } = await supabase.rpc("submit_truefalse", { p_exercise: exerciseId, p_answer: answer });
  if (error || !data) {
    if (error) console.error("submit_truefalse:", error.code, error.message);
    return { error: t("answerFailed") };
  }
  return { results: data as (StatementResult & { id: string })[] };
}

export async function submitEssay(
  slug: string,
  lessonId: string,
  exerciseId: string,
  text: string,
): Promise<{ result: EssayResult } | { error: string }> {
  const { supabase } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);
  const t = await getTranslations("Lesson");
  const { data, error } = await supabase.rpc("submit_essay", { p_exercise: exerciseId, p_text: text });
  if (error || !data) {
    if (error) console.error("submit_essay:", error.code, error.message);
    return { error: t("essayFailed") };
  }
  return { result: data as EssayResult };
}
