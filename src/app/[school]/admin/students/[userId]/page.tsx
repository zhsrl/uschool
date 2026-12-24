import { FileText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { CopyCode } from "@/components/app/copy-code";
import { TextField } from "@/components/app/fields";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { ActionSwitch, ConfirmButton, ResetPasswordButton } from "@/components/app/admin-controls";
import { StudentLogins } from "@/components/app/student-logins";
import { StudentProgress } from "@/components/app/student-progress";
import { StudentCourses } from "@/components/app/student-courses";
import { Section } from "@/components/app/section";
import { PageHeader } from "@/components/patterns/page-header";
import { Crumbs } from "@/components/app/crumbs";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lessonStatus } from "@/lib/schedule";
import { requireAdmin } from "@/lib/tenant";
import { courseProgress, type LessonProgress } from "@/lib/progress";
import type { Course, Lesson, Membership, Module } from "@/lib/types";
import { removeStudent, resetStudentPassword, saveStudent, setStudentActive } from "../../actions";

const activeTab = "data-[state=active]:bg-primary data-[state=active]:text-on-primary";

export default async function StudentPage({ params }: PageProps<"/[school]/admin/students/[userId]">) {
  const { school: slug, userId } = await params;
  const { school, supabase } = await requireAdmin(slug);
  const { data } = await supabase
    .from("school_memberships")
    .select("*")
    .eq("school_id", school.id)
    .eq("user_id", userId)
    .eq("role", "student")
    .maybeSingle();
  if (!data) notFound();
  const student = data as Membership;
  const t = await getTranslations("Students");
  const tCommon = await getTranslations("Common");
  const tCourses = await getTranslations("StudentCourses");
  const [profile, courses, enrollments] = await Promise.all([
    supabase.from("profiles").select("email").eq("id", userId).single(),
    supabase.from("courses").select("*").eq("school_id", school.id).order("sort_order"),
    supabase.from("course_enrollments").select("course_id, expires_at, revoked_at").eq("school_id", school.id).eq("user_id", userId),
  ]);
  const personal = new Map((enrollments.data ?? []).map((e) => [e.course_id, { expires_at: e.expires_at, revoked_at: e.revoked_at }]));

  // Потоки студента и курсы, которые открывает каждый из них.
  const memberOf = await supabase
    .from("stream_members")
    .select("stream_id, expires_at, revoked_at")
    .eq("school_id", school.id)
    .eq("user_id", userId);
  const memberRows = new Map((memberOf.data ?? []).map((row) => [row.stream_id, { expires_at: row.expires_at, revoked_at: row.revoked_at }]));
  const streamIds = (memberOf.data ?? []).map((row) => row.stream_id);
  const [streamRows, streamCourseRows] = streamIds.length
    ? await Promise.all([
        supabase.from("streams").select("id, name").eq("school_id", school.id).in("id", streamIds).order("created_at"),
        supabase.from("stream_courses").select("stream_id, course_id").eq("school_id", school.id).in("stream_id", streamIds),
      ])
    : [{ data: [] as { id: string; name: string }[] }, { data: [] as { stream_id: string; course_id: string }[] }];
  const courseById = new Map(((courses.data ?? []) as Course[]).map((course) => [course.id, course]));
  const streams = (streamRows.data ?? []).map((stream) => ({
    ...stream,
    row: memberRows.get(stream.id) ?? { expires_at: null, revoked_at: null },
    courses: (streamCourseRows.data ?? [])
      .filter((row) => row.stream_id === stream.id)
      .map((row) => courseById.get(row.course_id))
      .filter((course): course is Course => Boolean(course)),
  }));
  const viaStreams = (courseId: string) =>
    streams.filter((s) => s.courses.some((c) => c.id === courseId)).map((s) => ({ id: s.id, name: s.name, row: s.row }));
  // Всё, что студенту открыто: назначенное лично и курсы его потоков (отозванное и истёкшее тоже числится, но помечено).
  const available = new Set([...personal.keys(), ...streams.flatMap((s) => s.courses.map((c) => c.id))]);
  const [modules, lessons, progress] = await Promise.all([
    supabase.from("modules").select("*").eq("school_id", school.id).order("sort_order"),
    supabase.from("lessons").select("*").eq("school_id", school.id).order("sort_order"),
    supabase.from("lesson_progress").select("*").eq("school_id", school.id).eq("user_id", userId),
  ]);
  const logins = await supabase
    .from("login_events")
    .select("ip, user_agent, created_at")
    .eq("school_id", school.id)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(500);
  const report = ((courses.data ?? []) as Course[])
    .filter((course) => available.has(course.id))
    .map((course) =>
      courseProgress(
        course,
        (modules.data ?? []) as Module[],
        // Черновики и ещё не открытые уроки студент не видит — в успеваемость они не входят.
        ((lessons.data ?? []) as Lesson[]).filter((lesson) => !lessonStatus(lesson)),
        (progress.data ?? []) as LessonProgress[],
      ),
    );
  const name = student.full_name || profile.data?.email || t("student");

  return (
    <>
      <Crumbs items={[{ label: t("title"), href: `/${slug}/admin/students` }, { label: name }]} />
      <PageHeader title={name} description={student.full_name ? profile.data?.email : undefined} />

      <Tabs defaultValue="account" className="flex flex-col gap-150">
        <TabsList aria-label={t("sections")} className="max-w-full self-start bg-island [&_.indicator]:bg-primary">
          <TabsTrigger value="account" className={activeTab}>{t("account")}</TabsTrigger>
          <TabsTrigger value="data" className={activeTab}>{t("data")}</TabsTrigger>
          <TabsTrigger value="courses" count={available.size} className={activeTab}>{t("access")}</TabsTrigger>
          <TabsTrigger value="streams" count={streams.length} className={activeTab}>{t("stream")}</TabsTrigger>
          <TabsTrigger value="progress" className={activeTab}>{t("progress")}</TabsTrigger>
          <TabsTrigger value="logins" className={activeTab}>{t("logins")}</TabsTrigger>
        </TabsList>

        <TabsContent value="account">
          <Section title={t("account")}>
          <ActionSwitch
            label={t("schoolAccess")}
            description={t("schoolAccessHint")}
            checked={student.is_active}
            action={setStudentActive.bind(null, slug, userId)}
          />
          <ResetPasswordButton action={resetStudentPassword.bind(null, slug, userId)} />
          <div>
            <ConfirmButton
              label={t("removeFromSchool")}
              title={t("removeTitle", { name })}
              description={t("removeText")}
              action={removeStudent.bind(null, slug, userId)}
            />
          </div>
        </Section>
        </TabsContent>

        <TabsContent value="data">
          <Section title={t("data")}>
          <ActionForm action={saveStudent.bind(null, slug, userId)}>
            <TextField label={t("fullName")} optional name="fullName" defaultValue={student.full_name} />
            <div className="flex flex-col gap-050">
              <span className="text-label-m">{t("studentId")}</span>
              <CopyCode code={userId} label={t("copyId")} />
            </div>
            <SubmitButton>{tCommon("save")}</SubmitButton>
          </ActionForm>
        </Section>
        </TabsContent>

        <TabsContent value="courses">
          <StudentCourses
            slug={slug}
            userId={userId}
            courses={((courses.data ?? []) as Course[]).map((course) => ({
              id: course.id,
              title: course.title,
              published: course.is_published,
              cover: course.cover_url,
              personal: personal.get(course.id) ?? null,
              streams: viaStreams(course.id),
            }))}
          />
        </TabsContent>

        <TabsContent value="streams">
          <Section title={t("stream")} description={t("streamsHint")}>
            {streams.length ? (
              <ul className="flex flex-col gap-100">
                {streams.map((stream) => (
                  <li key={stream.id} className="flex flex-col gap-100 rounded-300 bg-canvas p-150">
                    <Link href={`/${slug}/admin/streams/${stream.id}`} className="text-title-m">
                      {stream.name}
                    </Link>
                    {stream.courses.length ? (
                      <ul className="flex flex-col gap-050">
                        {stream.courses.map((course) => (
                          <li key={course.id} className="flex items-center justify-between gap-150">
                            <span className="min-w-0 truncate text-body-m">{course.title}</span>
                            {course.is_published ? null : <Badge tone="warning" icon={<FileText />}>{tCourses("draft")}</Badge>}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-body-s text-text-muted">{t("noStreamCourses")}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-m text-text-muted">{t("noStreams")}</p>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="progress">
          <StudentProgress courses={report} failed={Boolean(progress.error)} />
        </TabsContent>

        <TabsContent value="logins">
          <StudentLogins events={logins.data ?? []} failed={Boolean(logins.error)} />
        </TabsContent>
      </Tabs>
    </>
  );
}
