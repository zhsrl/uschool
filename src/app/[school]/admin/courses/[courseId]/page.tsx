import { getLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import { LinkButton, TextField } from "@/components/app/fields";
import Image from "next/image";
import { FileText, ImageIcon } from "lucide-react";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/app/admin-controls";
import { CourseAgreement, type AcceptedAgreement } from "@/components/app/course-agreement";
import { CourseCertificate } from "@/components/app/course-certificate";
import { CreateDialog } from "@/components/app/create-dialog";
import { ImageField } from "@/components/app/image-field";
import { LanguageField } from "@/components/app/language-field";
import { ModuleAccordion } from "@/components/app/module-accordion";
import { CourseSettingsDialog } from "@/components/app/course-settings-dialog";
import { CourseStudents } from "@/components/app/course-students";
import { Section } from "@/components/app/section";
import { SortableLessons } from "@/components/app/sortable-lessons";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Switch } from "@/components/ui/switch";
import { Crumbs } from "@/components/app/crumbs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { can } from "@/lib/permissions";
import { formatOpening, lessonStatus } from "@/lib/schedule";
import { requirePermission } from "@/lib/tenant";
import type { Course, Lesson, Membership, Module, PlanUsage } from "@/lib/types";
import { createItem, deleteItem, reissueCertificate, reorderItems, saveAgreement, saveCertificate, saveCourse, saveImage, saveLesson, saveModule } from "../../actions";

const activeTab = "data-[state=active]:bg-primary data-[state=active]:text-on-primary";

export default async function AdminCoursePage({ params }: PageProps<"/[school]/admin/courses/[courseId]">) {
  const { school: slug, courseId } = await params;
  const { school, supabase, membership } = await requirePermission(slug, "content");
  // Состав курса — дело кураторов и менеджеров доступа; выдаёт доступ только второй.
  const showStudents = can(membership, "students", "access");
  const { data } = await supabase.from("courses").select("*").eq("id", courseId).eq("school_id", school.id).maybeSingle();
  if (!data) notFound();
  const course = data as Course;
  const t = await getTranslations("AdminCourse");
  const tNav = await getTranslations("Nav");
  const tSchedule = await getTranslations("Schedule");
  const locale = await getLocale();
  const statusText = (lesson: Lesson) => {
    const status = lessonStatus(lesson);
    return status && (status.key === "draft" ? tSchedule("draft") : tSchedule("opens", { date: formatOpening(status.at, locale) }));
  };
  const modules = ((await supabase.from("modules").select("*").eq("course_id", course.id).order("sort_order")).data ?? []) as Module[];
  const lessons = (
    modules.length
      ? ((await supabase.from("lessons").select("*").in("module_id", modules.map((m) => m.id)).order("sort_order")).data ?? [])
      : []
  ) as Lesson[];

  const { data: usage } = await supabase.rpc("school_usage", { p_school: school.id }).maybeSingle<PlanUsage>();
  const { data: certificates } = await supabase
    .from("certificates")
    .select("id, student_name, issued_at")
    .eq("course_id", course.id)
    .order("issued_at", { ascending: false });

  const [{ data: versions }, { data: acceptances }, { data: exemptions }] = await Promise.all([
    supabase.from("agreement_versions").select("body").eq("course_id", course.id).order("version", { ascending: false }).limit(1),
    supabase
      .from("agreement_acceptances")
      .select("id, user_id, student_name, version, accepted_at")
      .eq("course_id", course.id)
      .order("accepted_at", { ascending: false }),
    supabase.from("agreement_exemptions").select("user_id").eq("course_id", course.id),
  ]);
  const accepted = (acceptances ?? []) as AcceptedAgreement[];
  const signed = new Set(accepted.map((item) => item.user_id));
  const exempt = new Set((exemptions ?? []).map((row) => row.user_id));

  const [memberships, enrollments] = await Promise.all([
    supabase
      .from("school_memberships")
      .select("*")
      .eq("school_id", school.id)
      .eq("role", "student")
      .order("full_name"),
    supabase.from("course_enrollments").select("user_id, expires_at, revoked_at").eq("school_id", school.id).eq("course_id", course.id),
  ]);
  const students = (memberships.data ?? []) as Membership[];
  const profiles = students.length
    ? ((await supabase.from("profiles").select("id, email").in("id", students.map((m) => m.user_id))).data ?? [])
    : [];
  const emails = new Map(profiles.map((p) => [p.id, p.email as string]));
  const personal = new Map((enrollments.data ?? []).map((e) => [e.user_id, { expires_at: e.expires_at, revoked_at: e.revoked_at }]));

  // Курс открыт и участникам потоков, в которых он есть.
  const linked = await supabase.from("stream_courses").select("stream_id").eq("school_id", school.id).eq("course_id", course.id);
  const streamIds = (linked.data ?? []).map((row) => row.stream_id);
  const [streamRows, memberRows] = streamIds.length
    ? await Promise.all([
        supabase.from("streams").select("id, name").eq("school_id", school.id).in("id", streamIds).order("created_at"),
        supabase.from("stream_members").select("stream_id, user_id, expires_at, revoked_at").eq("school_id", school.id).in("stream_id", streamIds),
      ])
    : [{ data: [] as { id: string; name: string }[] }, { data: [] as { stream_id: string; user_id: string; expires_at: string | null; revoked_at: string | null }[] }];
  const viaStreams = (userId: string) =>
    (streamRows.data ?? []).flatMap((stream) => {
      const row = (memberRows.data ?? []).find((member) => member.stream_id === stream.id && member.user_id === userId);
      return row ? [{ id: stream.id, name: stream.name, row: { expires_at: row.expires_at, revoked_at: row.revoked_at } }] : [];
    });
  const hasAccess = (userId: string) => personal.has(userId) || viaStreams(userId).length > 0;
  const visible = lessons.filter((l) => !lessonStatus(l));
  const { data: progress } = visible.length
    ? await supabase
        .from("lesson_progress")
        .select("user_id")
        .in("lesson_id", visible.map((l) => l.id))
        .not("completed_at", "is", null)
    : { data: [] };
  const passed = (userId: string) => (progress ?? []).filter((row) => row.user_id === userId).length;

  return (
    <>
      <Crumbs items={[{ label: tNav("courses"), href: `/${slug}/admin/courses` }, { label: course.title }]} />
      {/* Вместо PageHeader: рядом с названием обложка. SidebarTrigger — кнопка меню на узких экранах. */}
      <header className="flex flex-col items-start gap-150 bp-100:flex-row">
        <SidebarTrigger className="shrink-0" />
        <div className="flex w-full min-w-0 flex-col gap-200 bp-100:flex-1 bp-100:flex-row">
          <div className="relative flex aspect-16/9 w-full shrink-0 items-center justify-center overflow-hidden rounded-300 bg-sunken bp-100:w-2/5">
            {course.cover_url ? (
              <Image src={course.cover_url} alt="" fill unoptimized className="object-cover" />
            ) : (
              <ImageIcon aria-hidden="true" className="size-400 text-text-muted" />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-200">
            <div className="flex flex-col items-start gap-100">
              <h1 className="text-heading-m wrap-break-word text-text bp-200:text-heading-l">{course.title}</h1>
              <Badge tone={course.is_published ? "success" : "neutral"} icon={course.is_published ? undefined : <FileText />}>{course.is_published ? t("published") : t("draft")}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-100">
              <LinkButton href={`/${slug}/courses/${course.id}`} variant="secondary" direction="forward">{t("preview")}</LinkButton>
              <CourseSettingsDialog save={saveCourse.bind(null, slug, course.id)}>
                <TextField label={t("name")} name="title" defaultValue={course.title} maxLength={160} required />
                <LanguageField defaultValue={course.language} />
                <TextField
                  label={t("renewUrl")}
                  hint={t("renewUrlHint")}
                  name="renewUrl"
                  type="url"
                  optional
                  maxLength={500}
                  placeholder="https://"
                  defaultValue={course.renew_url ?? ""}
                />
                <div className="flex flex-col gap-100">
                  <h3 className="text-label-m text-text">{t("cover")}</h3>
                  <ImageField
                    url={course.cover_url}
                    folder={`${school.id}/courses`}
                    label={t("uploadCover")}
                    removeLabel={t("removeCover")}
                    note={t("coverNote")}
                    save={saveImage.bind(null, slug, { kind: "course", id: course.id })}
                  />
                </div>
                <Switch
                  name="published"
                  label={t("published")}
                  description={t("publishedHint")}
                  defaultChecked={course.is_published}
                />
                <div className="flex flex-col gap-100">
                  <h3 className="text-label-m text-text">{t("deletion")}</h3>
                  <Alert
                    tone="error"
                    title={t("irreversible")}
                    action={
                      <ConfirmButton
                        variant="secondary"
                        label={t("deleteCourse")}
                        title={t("deleteTitle", { title: course.title })}
                        description={t("deleteText")}
                        action={deleteItem.bind(null, slug, "courses", course.id, `/${slug}/admin/courses`)}
                      />
                    }
                  >
                    {t("deleteShort")}
                  </Alert>
                </div>
              </CourseSettingsDialog>
            </div>
          </div>
        </div>
      </header>

      <Tabs defaultValue="modules" className="flex flex-col gap-150">
        <TabsList aria-label={t("sections")} width="full" className="bg-island [&_.indicator]:bg-primary">
          {showStudents ? (
            <TabsTrigger value="students" count={students.filter((s) => hasAccess(s.user_id)).length} className={activeTab}>{t("students")}</TabsTrigger>
          ) : null}
          <TabsTrigger value="modules" count={modules.length} className={activeTab}>{t("modules")}</TabsTrigger>
          <TabsTrigger value="agreement" className={activeTab}>{t("agreement")}</TabsTrigger>
          <TabsTrigger value="certificate" className={activeTab}>{t("certificate")}</TabsTrigger>
        </TabsList>

        {showStudents ? (
        <TabsContent value="students">
          <CourseStudents
            slug={slug}
            courseId={course.id}
            manage={can(membership, "access")}
            students={students.map((student) => {
              const email = emails.get(student.user_id) ?? "";
              return {
                id: student.user_id,
                name: student.full_name || email || t("student"),
                email,
                note: [
                  student.full_name ? email : "",
                  student.is_active ? "" : t("accessOff"),
                  hasAccess(student.user_id) && visible.length ? t("passed", { done: passed(student.user_id), total: visible.length }) : "",
                ]
                  .filter(Boolean)
                  .join(" · "),
                personal: personal.get(student.user_id) ?? null,
                streams: viaStreams(student.user_id),
              };
            })}
          />
        </TabsContent>
        ) : null}

        <TabsContent value="modules" className="flex flex-col gap-150">
          <div className="flex justify-end">
            <CreateDialog
              trigger={t("newModule")}
              title={t("newModule")}
              submit={t("addModule")}
              action={createItem.bind(null, slug, "modules", course.id)}
            />
          </div>
          {modules.length ? null : (
            <Section title={t("noModules")} description={t("noModulesText")}>
              {null}
            </Section>
          )}
          <ModuleAccordion
            reorder={reorderItems.bind(null, slug, "modules", course.id)}
            items={modules.map((module) => {
              const own = lessons.filter((l) => l.module_id === module.id);
              return {
                id: module.id,
                title: module.title,
                description: module.description ?? "",
                note: t("lessonsCount", { count: own.length }),
                action: (
                  <CreateDialog
                    trigger={t("lesson")}
                    title={t("newLessonIn", { module: module.title })}
                    submit={t("addLesson")}
                    variant="secondary"
                    size="s"
                    action={createItem.bind(null, slug, "lessons", module.id)}
                  />
                ),
                body: own.length ? (
                  <SortableLessons
                    reorder={reorderItems.bind(null, slug, "lessons", module.id)}
                    items={own.map((lesson) => ({
                      id: lesson.id,
                      title: lesson.title,
                      description: lesson.description ?? "",
                      status: statusText(lesson),
                      href: `/${slug}/admin/lessons/${lesson.id}`,
                      save: saveLesson.bind(null, slug, lesson.id),
                      remove: deleteItem.bind(null, slug, "lessons", lesson.id, null),
                    }))}
                  />
                ) : (
                  <p className="text-body-m text-text-muted">{t("noLessons")}</p>
                ),
                save: saveModule.bind(null, slug, module.id),
                remove: deleteItem.bind(null, slug, "modules", module.id, null),
              };
            })}
          />
        </TabsContent>

        <TabsContent value="agreement" className="flex flex-col gap-150">
          <CourseAgreement
            slug={slug}
            enabled={course.agreement_enabled}
            body={versions?.[0]?.body ?? ""}
            hasPro={usage?.has_pro !== false}
            canSeePlans={membership.role === "admin"}
            accepted={accepted}
            unsigned={students
              .filter((s) => s.is_active && hasAccess(s.user_id) && !signed.has(s.user_id))
              .map((s) => ({ id: s.user_id, name: s.full_name || emails.get(s.user_id) || t("student"), exempt: exempt.has(s.user_id) }))}
            save={saveAgreement.bind(null, slug, course.id)}
          />
        </TabsContent>

        <TabsContent value="certificate" className="flex flex-col gap-150">
          <CourseCertificate
            slug={slug}
            course={course}
            school={school}
            hasPro={usage?.has_pro !== false}
            canSeePlans={membership.role === "admin"}
            issued={certificates ?? []}
            save={saveCertificate.bind(null, slug, course.id)}
            reissue={(id) => reissueCertificate.bind(null, slug, course.id, id)}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
