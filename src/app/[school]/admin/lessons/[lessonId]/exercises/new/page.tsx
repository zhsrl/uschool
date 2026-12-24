import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ColumnsEditor } from "@/components/app/columns-editor";
import { Crumbs } from "@/components/app/crumbs";
import { LinkButton } from "@/components/app/fields";
import { EssayEditor } from "@/components/app/essay-editor";
import { GapsEditor } from "@/components/app/gaps-editor";
import { PairsEditor } from "@/components/app/pairs-editor";
import { QuizEditor } from "@/components/app/quiz-editor";
import { SentencesEditor } from "@/components/app/sentences-editor";
import { TrueFalseEditor } from "@/components/app/truefalse-editor";
import { WordsEditor } from "@/components/app/words-editor";
import { PageHeader } from "@/components/patterns/page-header";
import { newColumn, newPair, newQuestion, newSentence, newStatement, newWord } from "@/lib/exercise";
import { exerciseNumber } from "@/lib/exercise-number";
import { requirePermission } from "@/lib/tenant";
import { saveColumns, saveEssay, saveGaps, saveTrueFalse, savePairs, saveQuiz, saveSentences, saveWords } from "../../../../actions";

export default async function NewExercisePage({
  params,
  searchParams,
}: PageProps<"/[school]/admin/lessons/[lessonId]/exercises/new">) {
  const { school: slug, lessonId } = await params;
  const { type } = await searchParams;
  const { school, supabase } = await requirePermission(slug, "content");
  const { data: lesson } = await supabase.from("lessons").select("id, title, module_id").eq("id", lessonId).eq("school_id", school.id).maybeSingle();
  if (!lesson || (type !== "quiz" && type !== "words" && type !== "sentences" && type !== "pairs" && type !== "columns" && type !== "gaps" && type !== "truefalse" && type !== "essay")) notFound();
  const t = await getTranslations("AdminLesson");
  const tNav = await getTranslations("Nav");
  const tTypes = await getTranslations("ExerciseTypes");
  const lessonPath = `/${slug}/admin/lessons/${lesson.id}`;
  const number = await exerciseNumber(supabase, lesson);
  const editor = { number, backHref: `${lessonPath}?tab=exercise`, isNew: true };

  return (
    <>
      <Crumbs
        items={[
          { label: tNav("courses"), href: `/${slug}/admin/courses` },
          { label: lesson.title, href: `${lessonPath}?tab=exercise` },
          { label: t("newExercise") },
        ]}
      />
      <PageHeader
        title={t("newExercise")}
        description={`${tTypes(type)} · ${lesson.title}`}
        actions={<LinkButton href={`${lessonPath}?tab=exercise`} variant="secondary" direction="back">{t("leave")}</LinkButton>}
      />
      {type === "words" ? (
        <WordsEditor {...editor} initial={{ title: "", words: [newWord()] }} save={saveWords.bind(null, slug, lesson.id, null)} />
      ) : type === "sentences" ? (
        <SentencesEditor
          {...editor}
          initial={{ title: "", sentences: [newSentence()] }}
          save={saveSentences.bind(null, slug, lesson.id, null)}
        />
      ) : type === "essay" ? (
        <EssayEditor {...editor} initial={{ title: "", prompt: "" }} save={saveEssay.bind(null, slug, lesson.id, null)} />
      ) : type === "truefalse" ? (
        <TrueFalseEditor {...editor} initial={{ title: "", statements: [newStatement()] }} save={saveTrueFalse.bind(null, slug, lesson.id, null)} />
      ) : type === "gaps" ? (
        <GapsEditor {...editor} initial={{ title: "", text: "" }} save={saveGaps.bind(null, slug, lesson.id, null)} />
      ) : type === "columns" ? (
        <ColumnsEditor {...editor} initial={{ title: "", columns: [newColumn(), newColumn()] }} save={saveColumns.bind(null, slug, lesson.id, null)} />
      ) : type === "pairs" ? (
        <PairsEditor {...editor} initial={{ title: "", pairs: [newPair(), newPair()] }} save={savePairs.bind(null, slug, lesson.id, null)} />
      ) : (
        <QuizEditor {...editor} initial={{ title: "", questions: [newQuestion()] }} save={saveQuiz.bind(null, slug, lesson.id, null)} />
      )}
    </>
  );
}
