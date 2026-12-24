import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ColumnsPlayer } from "@/components/app/columns-player";
import { Crumbs } from "@/components/app/crumbs";
import { LinkButton } from "@/components/app/fields";
import { EssayPlayer } from "@/components/app/essay-player";
import { GapsPlayer } from "@/components/app/gaps-player";
import { PairsPlayer } from "@/components/app/pairs-player";
import { QuizPlayer } from "@/components/app/quiz-player";
import { SentencesPlayer } from "@/components/app/sentences-player";
import { TrueFalsePlayer } from "@/components/app/truefalse-player";
import { WordsPlayer } from "@/components/app/words-player";
import { PageHeader } from "@/components/patterns/page-header";
import type { Columns, Essay, ExerciseType, Gaps, Pairs, Quiz, Sentences, TrueFalse, Words } from "@/lib/exercise";
import { requireMember } from "@/lib/tenant";
import { submitColumns, submitEssay, submitGaps, submitPair, submitQuiz, submitSentence, submitTrueFalse, submitWord } from "../../actions";

export default async function TakeExercisePage({ params }: PageProps<"/[school]/lessons/[lessonId]/exercises/[exerciseId]">) {
  const { school: slug, lessonId, exerciseId } = await params;
  const { school, supabase, membership } = await requireMember(slug, `/${slug}/lessons/${lessonId}/exercises/${exerciseId}`);
  const [{ data: lesson }, { data: exercise }] = await Promise.all([
    supabase.from("lessons").select("id, title").eq("id", lessonId).eq("school_id", school.id).maybeSingle(),
    supabase.from("exercises").select("id, type").eq("id", exerciseId).eq("lesson_id", lessonId).eq("school_id", school.id).maybeSingle(),
  ]);
  if (!lesson || !exercise) notFound();
  const t = await getTranslations("Lesson");
  const tCourses = await getTranslations("Courses");
  const reader = { quiz: "get_quiz", words: "get_words", sentences: "get_sentences", pairs: "get_pairs", columns: "get_columns", gaps: "get_gaps", truefalse: "get_truefalse", essay: "get_essay" }[exercise.type as ExerciseType];
  const { data } = await supabase.rpc(reader, { p_exercise: exercise.id });
  if (!data) notFound();
  const content = data as Quiz | Words | Sentences | Pairs | Columns | Gaps | TrueFalse | Essay;
  const preview = membership.role !== "student";
  const lessonPath = `/${slug}/lessons/${lesson.id}`;

  return (
    <>
      <Crumbs
        items={[
          { label: tCourses("title"), href: `/${slug}/courses` },
          { label: lesson.title, href: lessonPath },
          { label: content.title },
        ]}
      />
      <PageHeader title={content.title} description={lesson.title} />
      {"prompt" in content ? (
        <EssayPlayer
          prompt={content.prompt}
          result={content.result}
          preview={preview}
          submit={submitEssay.bind(null, slug, lesson.id, exercise.id)}
        />
      ) : "statements" in content ? (
        <TrueFalsePlayer statements={content.statements} preview={preview} submit={submitTrueFalse.bind(null, slug, lesson.id, exercise.id)} />
      ) : "parts" in content ? (
        <GapsPlayer
          parts={content.parts}
          options={content.options}
          result={content.result}
          preview={preview}
          submit={submitGaps.bind(null, slug, lesson.id, exercise.id)}
        />
      ) : "columns" in content ? (
        <ColumnsPlayer
          columns={content.columns}
          words={content.words}
          preview={preview}
          submit={submitColumns.bind(null, slug, lesson.id, exercise.id)}
        />
      ) : "words" in content ? (
        <WordsPlayer words={content.words} preview={preview} submit={submitWord.bind(null, slug, lesson.id, exercise.id)} />
      ) : "sentences" in content ? (
        <SentencesPlayer sentences={content.sentences} preview={preview} submit={submitSentence.bind(null, slug, lesson.id, exercise.id)} />
      ) : "pairs" in content ? (
        <PairsPlayer
          pairs={content.pairs}
          options={content.options}
          preview={preview}
          submit={submitPair.bind(null, slug, lesson.id, exercise.id)}
        />
      ) : (
        <QuizPlayer quiz={content} preview={preview} submit={submitQuiz.bind(null, slug, lesson.id, exercise.id)} />
      )}
      <div>
        <LinkButton href={lessonPath} variant="secondary" direction="back">{t("toLesson")}</LinkButton>
      </div>
    </>
  );
}
