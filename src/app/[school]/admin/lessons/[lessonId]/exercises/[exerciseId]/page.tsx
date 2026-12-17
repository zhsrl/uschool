import { DATE_LOCALES } from "@/lib/schedule";
import { getLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ColumnsEditor } from "@/components/app/columns-editor";
import { Crumbs } from "@/components/app/crumbs";
import { LinkButton } from "@/components/app/fields";
import { ColumnsDetails, ExerciseAnswers, GapsDetails, PairsDetails, QuizDetails, SentencesDetails, TrueFalseDetails, WordsDetails } from "@/components/app/exercise-answers";
import { EssayEditor } from "@/components/app/essay-editor";
import { EssayGrade } from "@/components/app/essay-grade";
import { GapsEditor } from "@/components/app/gaps-editor";
import { PairsEditor } from "@/components/app/pairs-editor";
import { QuizEditor } from "@/components/app/quiz-editor";
import { SentencesEditor } from "@/components/app/sentences-editor";
import { TrueFalseEditor } from "@/components/app/truefalse-editor";
import { WordsEditor } from "@/components/app/words-editor";
import { PageHeader } from "@/components/patterns/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type Column, type ColumnsReview, type EssayReview, type ExerciseType, type GapsReview, type Pair, type PairsReview, type QuizQuestion, type QuizReview, type Sentence, type SentencesReview, type Statement, type TrueFalseReview, type Word, type WordsReview } from "@/lib/exercise";
import { exerciseNumber } from "@/lib/exercise-number";
import { requireAdmin } from "@/lib/tenant";
import { gradeEssay, resetSubmission, saveColumns, saveEssay, saveGaps, savePairs, saveQuiz, saveSentences, saveTrueFalse, saveWords } from "../../../../actions";

const activeTab = "data-[state=active]:bg-primary data-[state=active]:text-on-primary";

export default async function ExercisePage({ params }: PageProps<"/[school]/admin/lessons/[lessonId]/exercises/[exerciseId]">) {
  const { school: slug, lessonId, exerciseId } = await params;
  const { school, supabase } = await requireAdmin(slug);
  const [{ data: lesson }, { data: exercise }] = await Promise.all([
    supabase.from("lessons").select("id, title, module_id").eq("id", lessonId).eq("school_id", school.id).maybeSingle(),
    supabase.from("exercises").select("id, title, type").eq("id", exerciseId).eq("lesson_id", lessonId).eq("school_id", school.id).maybeSingle(),
  ]);
  if (!lesson || !exercise) notFound();
  const [{ data: content }, { data: submissions }] = await Promise.all([
    supabase.from("exercise_contents").select("content").eq("exercise_id", exercise.id).single(),
    supabase.from("exercise_submissions").select("*").eq("exercise_id", exercise.id).order("created_at", { ascending: false }),
  ]);
  const userIds = (submissions ?? []).map((s) => s.user_id as string);
  const [{ data: members }, { data: profiles }] = userIds.length
    ? await Promise.all([
        supabase.from("school_memberships").select("user_id, full_name").eq("school_id", school.id).in("user_id", userIds),
        supabase.from("profiles").select("id, email").in("id", userIds),
      ])
    : [{ data: [] }, { data: [] }];
  const names = new Map((members ?? []).map((m) => [m.user_id, m.full_name as string]));
  const emails = new Map((profiles ?? []).map((p) => [p.id, p.email as string]));
  const t = await getTranslations("AdminLesson");
  const tNav = await getTranslations("Nav");
  const tTypes = await getTranslations("ExerciseTypes");
  const tCourse = await getTranslations("AdminCourse");
  const locale = await getLocale();
  const lessonPath = `/${slug}/admin/lessons/${lesson.id}`;
  const number = await exerciseNumber(supabase, lesson, exercise.id);
  const type = exercise.type as ExerciseType;
  const editor = { number, backHref: `${lessonPath}?tab=exercise`, isNew: false };

  return (
    <>
      <Crumbs
        items={[
          { label: tNav("courses"), href: `/${slug}/admin/courses` },
          { label: lesson.title, href: `${lessonPath}?tab=exercise` },
          { label: exercise.title },
        ]}
      />
      <PageHeader
        title={exercise.title}
        description={`${tTypes(type)} · ${lesson.title}`}
        actions={<LinkButton href={`${lessonPath}?tab=exercise`} variant="secondary" direction="back">{t("leave")}</LinkButton>}
      />
      <Tabs defaultValue="exercise" className="flex flex-col gap-150">
        <TabsList aria-label={t("exerciseSections")} width="full" className="bg-island [&_.indicator]:bg-primary">
          <TabsTrigger value="exercise" className={activeTab}>{t("exercise")}</TabsTrigger>
          <TabsTrigger value="answers" count={userIds.length} className={activeTab}>{t("answers")}</TabsTrigger>
        </TabsList>
        {/* forceMount: переключение на «Ответы» не должно стирать несохранённые правки. */}
        <TabsContent value="exercise" forceMount className="data-[state=inactive]:hidden">
          {type === "words" ? (
            <WordsEditor
              {...editor}
              initial={{ title: exercise.title, words: (content?.content.words ?? []) as Word[] }}
              save={saveWords.bind(null, slug, lesson.id, exercise.id)}
            />
          ) : type === "sentences" ? (
            <SentencesEditor
              {...editor}
              initial={{ title: exercise.title, sentences: (content?.content.sentences ?? []) as Sentence[] }}
              save={saveSentences.bind(null, slug, lesson.id, exercise.id)}
            />
          ) : type === "essay" ? (
            <EssayEditor
              {...editor}
              initial={{ title: exercise.title, prompt: (content?.content.prompt ?? "") as string }}
              save={saveEssay.bind(null, slug, lesson.id, exercise.id)}
            />
          ) : type === "truefalse" ? (
            <TrueFalseEditor
              {...editor}
              initial={{ title: exercise.title, statements: (content?.content.statements ?? []) as Statement[] }}
              save={saveTrueFalse.bind(null, slug, lesson.id, exercise.id)}
            />
          ) : type === "gaps" ? (
            <GapsEditor
              {...editor}
              initial={{ title: exercise.title, text: (content?.content.text ?? "") as string }}
              save={saveGaps.bind(null, slug, lesson.id, exercise.id)}
            />
          ) : type === "columns" ? (
            <ColumnsEditor
              {...editor}
              initial={{ title: exercise.title, columns: (content?.content.columns ?? []) as Column[] }}
              save={saveColumns.bind(null, slug, lesson.id, exercise.id)}
            />
          ) : type === "pairs" ? (
            <PairsEditor
              {...editor}
              initial={{ title: exercise.title, pairs: (content?.content.pairs ?? []) as Pair[] }}
              save={savePairs.bind(null, slug, lesson.id, exercise.id)}
            />
          ) : (
            <QuizEditor
              {...editor}
              initial={{ title: exercise.title, questions: (content?.content.questions ?? []) as QuizQuestion[] }}
              save={saveQuiz.bind(null, slug, lesson.id, exercise.id)}
            />
          )}
        </TabsContent>
        <TabsContent value="answers">
          <ExerciseAnswers
            items={(submissions ?? []).map((s) => ({
              id: s.user_id as string,
              name: names.get(s.user_id) || emails.get(s.user_id) || tCourse("student"),
              email: emails.get(s.user_id) ?? "",
              score: s.score as number | null,
              max: s.max_score as number,
              date: new Date(s.created_at).toLocaleString(DATE_LOCALES[locale], { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Almaty" }),
              details:
                type === "words" ? (
                  <WordsDetails review={s.review as WordsReview} />
                ) : type === "sentences" ? (
                  <SentencesDetails review={s.review as SentencesReview} />
                ) : type === "essay" ? (
                  <EssayGrade
                    text={(s.review as EssayReview)[0]?.text ?? ""}
                    comment={(s.review as EssayReview)[0]?.comment ?? ""}
                    score={s.score as number | null}
                    save={gradeEssay.bind(null, slug, exercise.id, s.user_id as string)}
                  />
                ) : type === "truefalse" ? (
                  <TrueFalseDetails review={s.review as TrueFalseReview} />
                ) : type === "gaps" ? (
                  <GapsDetails
                    review={s.review as GapsReview}
                    parts={content?.content.parts as string[] | undefined}
                    gaps={content?.content.gaps as string[] | undefined}
                  />
                ) : type === "columns" ? (
                  <ColumnsDetails review={s.review as ColumnsReview} />
                ) : type === "pairs" ? (
                  <PairsDetails review={s.review as PairsReview} />
                ) : (
                  <QuizDetails review={s.review as QuizReview} />
                ),
              progress: type !== "essay" && s.review.length < s.max_score ? t("answered", { done: s.review.length, total: s.max_score }) : undefined,
              reset: resetSubmission.bind(null, slug, exercise.id, s.user_id as string),
            }))}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
