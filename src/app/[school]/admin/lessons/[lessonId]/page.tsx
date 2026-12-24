import { getLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { LinkButton } from "@/components/app/fields";
import { notFound } from "next/navigation";
import { ExerciseList } from "@/components/app/exercise-list";
import { ImageField } from "@/components/app/image-field";
import { LessonSettings } from "@/components/app/lesson-settings";
import { MaterialDialog } from "@/components/app/material-dialog";
import { MaterialRow } from "@/components/app/material-row";
import { VideoForm } from "@/components/app/video-form";
import { Crumbs } from "@/components/app/crumbs";
import { Card } from "@/components/ui/card";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type ExerciseType } from "@/lib/exercise";
import { materialHref } from "@/lib/materials";
import { formatOpening, lessonStatus, toFields } from "@/lib/schedule";
import { requirePermission } from "@/lib/tenant";
import { invoke } from "@/lib/functions";
import type { Attachment, Course, KinescopeSettings, KinescopeStatus, Lesson, Module } from "@/lib/types";
import { getPlayback } from "../../../(student)/lessons/[lessonId]/actions";
import { addMaterial, deleteExercise, deleteItem, refreshVideo, removeAttachment, removeVideo, reorderItems, saveImage, saveLesson, saveVideoLink, startVideoUpload, updateMaterial } from "../../actions";

const activeTab = "data-[state=active]:bg-primary data-[state=active]:text-on-primary";

/** Из какого списка в содержимом считать пункты упражнения. */
const ITEMS = { quiz: "questions", words: "words", sentences: "sentences", pairs: "pairs", columns: "columns", gaps: "gaps", truefalse: "statements" } as const;

export default async function AdminLessonPage({ params, searchParams }: PageProps<"/[school]/admin/lessons/[lessonId]">) {
  const { school: slug, lessonId } = await params;
  const { school, supabase, user, membership } = await requirePermission(slug, "content");
  const { data } = await supabase.from("lessons").select("*").eq("id", lessonId).eq("school_id", school.id).maybeSingle();
  if (!data) notFound();
  const lesson = data as Lesson;
  const t = await getTranslations("AdminLesson");
  const tCourse = await getTranslations("AdminCourse");
  const tNav = await getTranslations("Nav");
  const tTypes = await getTranslations("ExerciseTypes");
  const tCounts = await getTranslations("Counts");
  const tSchedule = await getTranslations("Schedule");
  const locale = await getLocale();
  const status = lessonStatus(lesson);
  const statusText = status && (status.key === "draft" ? tSchedule("draft") : tSchedule("opens", { date: formatOpening(status.at, locale) }));
  /** «3 слова», «2 пары» — сколько пунктов в упражнении. */
  const size = (type: ExerciseType, content: Record<string, unknown[]> | undefined) =>
    type === "essay" ? tCounts("essay") : tCounts(type, { n: content?.[ITEMS[type]]?.length ?? 0 });
  const courseModule = (await supabase.from("modules").select("*").eq("id", lesson.module_id).single()).data as Module;
  const course = (await supabase.from("courses").select("*").eq("id", courseModule.course_id).single()).data as Course;
  const { data: video } = await supabase.from("lesson_videos").select("video_url, kinescope_status").eq("lesson_id", lesson.id).maybeSingle();
  const kinescope = await invoke<KinescopeSettings>(supabase, "kinescope", { action: "get", schoolId: school.id });
  const files = ((await supabase.from("lesson_attachments").select("*").eq("lesson_id", lesson.id).order("created_at")).data ??
    []) as Attachment[];
  const exercises = (await supabase.from("exercises").select("id, title, type").eq("lesson_id", lesson.id).order("sort_order")).data ?? [];
  const { data: contents } = exercises.length
    ? await supabase.from("exercise_contents").select("exercise_id, content").in("exercise_id", exercises.map((e) => e.id))
    : { data: [] };
  const contentOf = new Map((contents ?? []).map((c) => [c.exercise_id, c.content]));
  const { tab } = await searchParams;
  const lessonPath = `/${slug}/admin/lessons/${lesson.id}`;
  const coursePath = `/${slug}/admin/courses/${course.id}`;

  return (
    <>
      <Crumbs
        items={[
          { label: tNav("courses"), href: `/${slug}/admin/courses` },
          { label: course.title, href: coursePath },
          { label: lesson.title },
        ]}
      />
      {/* Вместо PageHeader: рядом с названием обложка. SidebarTrigger — кнопка меню на узких экранах. */}
      <header className="flex flex-wrap items-center justify-between gap-x-300 gap-y-150 pt-100 pb-050">
        <div className="flex min-w-0 flex-1 items-center gap-150">
          <SidebarTrigger className="shrink-0" />
          <span aria-hidden="true" className="relative flex aspect-16/9 h-600 shrink-0 items-center justify-center overflow-hidden rounded-200 bg-sunken text-title-m text-text-muted">
            {lesson.cover_url ? (
              <Image src={lesson.cover_url} alt="" fill unoptimized className="object-cover" />
            ) : (
              Array.from(lesson.title)[0]?.toUpperCase()
            )}
          </span>
          <div className="flex min-w-0 flex-col gap-050">
            <h1 className="text-heading-m wrap-break-word text-text bp-200:text-heading-l">{lesson.title}</h1>
            <p className="text-body-m text-text-muted">{[courseModule.title, statusText].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-100 bp-200:w-auto">
          <LinkButton href={`/${slug}/lessons/${lesson.id}`} variant="secondary" direction="forward">{tCourse("preview")}</LinkButton>
          <LessonSettings
            values={{
              title: lesson.title,
              description: lesson.description,
              published: lesson.is_published !== false,
              from: lesson.available_from ? toFields(lesson.available_from) : null,
            }}
            cover={
              <ImageField
                url={lesson.cover_url}
                folder={`${school.id}/lessons`}
                label={tCourse("uploadCover")}
                removeLabel={tCourse("removeCover")}
                note={tCourse("coverNote")}
                save={saveImage.bind(null, slug, { kind: "lesson", id: lesson.id })}
              />
            }
            save={saveLesson.bind(null, slug, lesson.id)}
            remove={deleteItem.bind(null, slug, "lessons", lesson.id, coursePath)}
          />
        </div>
      </header>

      <Tabs defaultValue={tab === "exercise" ? "exercise" : "video"} className="flex flex-col gap-150">
        <TabsList aria-label={t("sections")} width="full" className="bg-island [&_.indicator]:bg-primary">
          <TabsTrigger value="video" className={activeTab}>{t("video")}</TabsTrigger>
          <TabsTrigger value="exercise" count={exercises.length} className={activeTab}>{t("exercise")}</TabsTrigger>
          <TabsTrigger value="files" count={files.length} className={activeTab}>{t("materials")}</TabsTrigger>
        </TabsList>

        <TabsContent value="video">
          <Card>
            <VideoForm
              key={lesson.video_provider ?? "none"}
              provider={lesson.video_provider}
              url={video?.video_url ?? null}
              status={(video?.kinescope_status as KinescopeStatus | null) ?? null}
              uploadReady={!("error" in kinescope) && Boolean(kinescope.projectId && kinescope.uploadTokenHint)}
              settingsHref={membership.role === "admin" ? `/${slug}/admin?tab=settings` : null}
              saveLink={saveVideoLink.bind(null, slug, lesson.id)}
              startUpload={startVideoUpload.bind(null, slug, lesson.id)}
              refresh={refreshVideo.bind(null, slug, lesson.id)}
              remove={removeVideo.bind(null, slug, lesson.id)}
              preview={{
                load: getPlayback.bind(null, slug, lesson.id),
                title: lesson.title,
                poster: lesson.cover_url,
                viewer: [user.email, membership.phone, `ID ${user.id.slice(0, 8)}`].filter(Boolean).join(" · "),
              }}
            />
          </Card>
        </TabsContent>

        <TabsContent value="exercise">
          <Card>
            <ExerciseList
              newPath={`${lessonPath}/exercises/new`}
              reorder={reorderItems.bind(null, slug, "exercises", lesson.id)}
              items={exercises.map((exercise) => ({
                id: exercise.id,
                type: exercise.type as ExerciseType,
                title: exercise.title,
                note: `${tTypes(exercise.type as ExerciseType)} · ${size(exercise.type as ExerciseType, contentOf.get(exercise.id))}`,
                href: `${lessonPath}/exercises/${exercise.id}`,
                remove: deleteExercise.bind(null, slug, exercise.id),
              }))}
            />
          </Card>
        </TabsContent>

        <TabsContent value="files">
          <Card>
            {files.length ? (
              <ul className="flex flex-col gap-100">
                {files.map((file) => (
                  <MaterialRow
                    key={file.id}
                    item={{ id: file.id, name: file.name, kind: file.kind, href: materialHref(slug, file), external: Boolean(file.url), url: file.url }}
                    update={updateMaterial.bind(null, slug, file.id)}
                    remove={removeAttachment.bind(null, slug, file.id)}
                  />
                ))}
              </ul>
            ) : null}
            <MaterialDialog action={addMaterial.bind(null, slug, lesson.id)} />
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
