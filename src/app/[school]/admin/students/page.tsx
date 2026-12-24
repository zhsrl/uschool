import { getLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import { Users } from "lucide-react";
import { AddStudentDialog } from "@/components/app/add-student-dialog";
import { Section } from "@/components/app/section";
import { StudentsTable } from "@/components/app/students-table";
import { PageHeader } from "@/components/patterns/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePermission } from "@/lib/tenant";
import { when } from "@/lib/progress";
import type { Membership } from "@/lib/types";
import { addStudent } from "../actions";

export default async function StudentsPage({ params }: PageProps<"/[school]/admin/students">) {
  const { school: slug } = await params;
  const { school, supabase } = await requirePermission(slug, "students");

  const [members, enrollments, courses, streams, streamMembers] = await Promise.all([
    supabase.from("school_memberships").select("*").eq("school_id", school.id).eq("role", "student").order("created_at"),
    supabase.from("course_enrollments").select("user_id, revoked_at").eq("school_id", school.id),
    supabase.from("courses").select("id, title").eq("school_id", school.id).order("sort_order"),
    supabase.from("streams").select("id, name").eq("school_id", school.id),
    supabase.from("stream_members").select("user_id, stream_id").eq("school_id", school.id),
  ]);
  const error = members.error ?? enrollments.error ?? courses.error ?? streams.error ?? streamMembers.error;
  if (error) throw new Error(error.message);
  const students = members.data as Membership[];
  const t = await getTranslations("Students");
  const locale = await getLocale();
  const { data: profiles } = students.length
    ? await supabase.from("profiles").select("id, email").in("id", students.map((s) => s.user_id))
    : { data: [] };
  const email = new Map((profiles ?? []).map((p) => [p.id, p.email]));
  const streamName = new Map((streams.data ?? []).map((stream) => [stream.id, stream.name]));
  const streamsOf = (userId: string) =>
    (streamMembers.data ?? []).filter((row) => row.user_id === userId).map((row) => streamName.get(row.stream_id) ?? "");
  // Последний открытый урок каждого студента: строки идут от новых к старым.
  // Названия уроков — функцией: строки уроков куратору закрыты.
  const { data: outline } = await supabase.rpc("lesson_outline", { p_school: school.id });
  const lessonTitle = new Map(((outline ?? []) as { lesson_id: string; title: string }[]).map((row) => [row.lesson_id, row.title]));
  const { data: progress } = await supabase
    .from("lesson_progress")
    .select("user_id, lesson_id, updated_at")
    .eq("school_id", school.id)
    .order("updated_at", { ascending: false });
  const last = new Map<string, { title: string; at: string }>();
  for (const row of (progress ?? []) as { user_id: string; lesson_id: string; updated_at: string }[]) {
    if (!last.has(row.user_id)) last.set(row.user_id, { title: lessonTitle.get(row.lesson_id) ?? "", at: row.updated_at });
  }

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<AddStudentDialog courses={courses.data!} action={addStudent.bind(null, slug)} />}
      />
      <Section title={t("total", { count: students.length })}>
        {students.length ? (
          <StudentsTable
            slug={slug}
            rows={students.map((student) => ({
              id: student.user_id,
              name: student.full_name ?? "",
              email: email.get(student.user_id) ?? "",
              streams: streamsOf(student.user_id),
              courses: enrollments.data!.filter((e) => e.user_id === student.user_id && !e.revoked_at).length,
              lastTitle: last.get(student.user_id)?.title ?? null,
              lastAt: last.has(student.user_id) ? when(last.get(student.user_id)!.at, locale) : null,
              active: student.is_active,
            }))}
          />
        ) : (
          <EmptyState size="s" title={t("emptyTitle")} description={t("emptyText")} icon={<Users />} />
        )}
      </Section>
    </>
  );
}
