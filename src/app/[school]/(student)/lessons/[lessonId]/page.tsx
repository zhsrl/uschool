import { getTranslations } from "next-intl/server";
import { ExerciseIcon } from "@/components/app/exercise-icon";
import { LinkButton } from "@/components/app/fields";
import { ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { LessonGuard } from "@/components/player/lesson-guard";
import { SecurePlayer } from "@/components/player/secure-player";
import { LessonStatus } from "@/components/app/lesson-status";
import { PageHeader } from "@/components/patterns/page-header";
import { Crumbs } from "@/components/app/crumbs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardHeading, CardTitle } from "@/components/ui/card";
import { materialHref } from "@/lib/materials";
import { requireMember } from "@/lib/tenant";
import type { ExerciseType } from "@/lib/exercise";
import type { Attachment, Course, Lesson, Module } from "@/lib/types";
import { getPlayback, trackLesson } from "./actions";

export default async function LessonPage({ params }: PageProps<"/[school]/lessons/[lessonId]">) {
  const { school: slug, lessonId } = await params;
  const { school, supabase, user, membership } = await requireMember(slug, `/${slug}/lessons/${lessonId}`);

  const { data } = await supabase.from("lessons").select("*").eq("id", lessonId).eq("school_id", school.id).maybeSingle();
  if (!data) notFound();
  const lesson = data as Lesson;
  const t = await getTranslations("Lesson");
  const tMaterials = await getTranslations("Materials");
  const tCourses = await getTranslations("Courses");

  const { data: moduleRow } = await supabase.from("modules").select("*").eq("id", lesson.module_id).single();
  const courseModule = moduleRow as Module;
  const [{ data: courseRow }, { data: siblings }, { data: files }] = await Promise.all([
    supabase.from("courses").select("*").eq("id", courseModule.course_id).single(),
    supabase.from("lessons").select("*").eq("module_id", lesson.module_id).order("sort_order"),
    supabase.from("lesson_attachments").select("*").eq("lesson_id", lesson.id).order("created_at"),
  ]);
  const course = courseRow as Course;
  const list = (siblings ?? []) as Lesson[];
  const index = list.findIndex((l) => l.id === lesson.id);
  const next = list[index + 1];
  const attachments = (files ?? []) as Attachment[];

  const exercises = (await supabase.from("exercises").select("id, title, type").eq("lesson_id", lesson.id).order("sort_order")).data ?? [];
  const { data: results } = exercises.length ? await supabase.rpc("my_exercise_results", { p_lesson: lesson.id }) : { data: [] };
  type Result = { exercise_id: string; score: number | null; max_score: number; done?: boolean };
  const scores = new Map(
    // Начатое, но не законченное упражнение оценку не показывает.
    ((results ?? []) as Result[]).filter((r) => r.done !== false).map((r) => [
      r.exercise_id,
      // Пустой балл — сочинение, которое преподаватель ещё не прочитал.
      r.score === null ? ({ tone: "warning", label: t("onReview") } as const) : ({ tone: "success", label: t("score", { score: r.score, max: r.max_score }) } as const),
    ]),
  );

  const isStudent = membership.role === "student";
  const progress = isStudent
    ? (await supabase.from("lesson_progress").select("completed_at").eq("lesson_id", lesson.id).eq("user_id", user.id).maybeSingle()).data
    : null;

  return (
    <LessonGuard>
      <Crumbs
        items={[
          { label: tCourses("title"), href: `/${slug}/courses` },
          { label: course.title, href: `/${slug}/courses/${course.id}` },
          { label: lesson.title },
        ]}
      />
      <PageHeader title={lesson.title} description={courseModule.title} />

      {lesson.video_provider ? (
        <Card>
          <SecurePlayer
            key={lesson.id}
            load={getPlayback.bind(null, slug, lesson.id)}
            poster={lesson.cover_url}
            title={lesson.title}
            onProgress={isStudent ? trackLesson.bind(null, slug, lesson.id) : undefined}
            viewer={[user.email, membership.phone, `ID ${user.id.slice(0, 8)}`].filter(Boolean).join(" · ")}
          />
        </Card>
      ) : null}

      {lesson.description ? (
        <Card>
          <CardHeader>
            <CardHeading>
              <CardTitle as="h2">{t("about")}</CardTitle>
            </CardHeading>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-line text-body-m">{lesson.description}</p>
          </CardContent>
        </Card>
      ) : null}

      {exercises.length ? (
        <Card>
          <CardHeader>
            <CardHeading>
              <CardTitle as="h2">{t("exercises")}</CardTitle>
            </CardHeading>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-100">
              {exercises.map((exercise) => (
                <li key={exercise.id} className="flex items-center gap-150 rounded-300 bg-canvas p-150">
                  <ExerciseIcon type={exercise.type as ExerciseType} />
                  <span className="min-w-0 flex-1 truncate text-body-m">{exercise.title}</span>
                  {scores.has(exercise.id) ? <Badge tone={scores.get(exercise.id)!.tone}>{scores.get(exercise.id)!.label}</Badge> : null}
                  <LinkButton href={`/${slug}/lessons/${lesson.id}/exercises/${exercise.id}`} size="s">
                    {scores.has(exercise.id) ? t("result") : t("start")}
                  </LinkButton>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {attachments.length ? (
        <Card>
          <CardHeader>
            <CardHeading>
              <CardTitle as="h2">{t("materials")}</CardTitle>
            </CardHeading>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-100">
              {attachments.map((file) => (
                <li key={file.id}>
                  <a
                    href={materialHref(slug, file)}
                    target={file.url ? "_blank" : undefined}
                    rel={file.url ? "noopener noreferrer" : undefined}
                    className="flex items-center gap-150 rounded-300 bg-canvas p-150 hover:bg-hover"
                  >
                    <ExternalLink aria-hidden="true" className="size-250 shrink-0 text-text-muted" />
                    <span className="min-w-0 flex-1 truncate text-body-m">{file.name}</span>
                    <span className="text-body-s text-text-muted">{tMaterials(file.kind)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {/* На широком экране статус стоит по центру между кнопками; на телефоне всё в столбик. */}
      <div className="flex flex-col items-start gap-150 bp-200:grid bp-200:grid-cols-3 bp-200:items-center">
        <div className="bp-200:justify-self-start">
          <LinkButton href={`/${slug}/courses/${course.id}`} variant="secondary" direction="back">
            {t("toCourse")}
          </LinkButton>
        </div>
        <div className="bp-200:col-start-2 bp-200:justify-self-center">
          {isStudent ? (
            <LessonStatus key={lesson.id} done={Boolean(progress?.completed_at)} track={trackLesson.bind(null, slug, lesson.id)} />
          ) : null}
        </div>
        {next ? (
          <div className="bp-200:col-start-3 bp-200:justify-self-end">
            <LinkButton href={`/${slug}/lessons/${next.id}`} variant="primary" direction="forward">{t("next")}</LinkButton>
          </div>
        ) : null}
      </div>
    </LessonGuard>
  );
}
