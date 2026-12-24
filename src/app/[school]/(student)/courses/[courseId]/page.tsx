import { Lock } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AgreementAccept } from "@/components/app/agreement-accept";
import { LinkButton } from "@/components/app/fields";
import { LessonList, type ListedLesson } from "@/components/app/lesson-list";
import { PageHeader } from "@/components/patterns/page-header";
import { RenewAccess } from "@/components/app/renew-access";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Crumbs } from "@/components/app/crumbs";
import { Card, CardContent, CardHeader, CardHeading, CardTitle, CardDescription } from "@/components/ui/card";
import { DATE_LOCALES, formatDay, SCHOOL_TIME_ZONE } from "@/lib/schedule";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/tenant";
import type { Course, Lesson, Module } from "@/lib/types";
import { acceptAgreement } from "./actions";

type ExpiredLesson = {
  lesson_id: string;
  module_id: string;
  module_title: string;
  module_sort_order: number;
  title: string;
  sort_order: number;
  completed: boolean;
  score: number | null;
  max_score: number | null;
};

export default async function CoursePage({ params }: PageProps<"/[school]/courses/[courseId]">) {
  const { school: slug, courseId } = await params;
  const { school, supabase, membership } = await requireMember(slug, `/${slug}/courses/${courseId}`);

  // RLS вернёт курс только при доступе; фильтр по школе не даёт открыть курс под чужим адресом.
  const { data } = await supabase.from("courses").select("*").eq("id", courseId).eq("school_id", school.id).maybeSingle();
  if (!data) notFound();
  const course = data as Course;
  const t = await getTranslations("Courses");
  const locale = await getLocale();

  // Срок доступа вышел: курс виден, уроки закрыты. Показываем прогресс и результаты и кнопку «Продлить доступ».
  if (membership.role === "student") {
    const state = await supabase.rpc("my_course_state", { p_course: course.id });
    if (state.data === "expired") {
      const outline = await supabase.rpc("expired_course_lessons", { p_course: course.id });
      if (outline.error) console.error("expired_course_lessons:", outline.error.code, outline.error.message);
      const rows = (outline.data ?? []) as ExpiredLesson[];
      const modulesById = new Map<string, { id: string; title: string; order: number; lessons: ExpiredLesson[] }>();
      for (const row of rows) {
        const group = modulesById.get(row.module_id) ?? { id: row.module_id, title: row.module_title, order: row.module_sort_order, lessons: [] };
        group.lessons.push(row);
        modulesById.set(row.module_id, group);
      }
      const groups = [...modulesById.values()].sort((a, b) => a.order - b.order);
      return (
        <>
          <Crumbs items={[{ label: t("title"), href: `/${slug}/courses` }, { label: course.title }]} />
          <PageHeader title={course.title} />
          <Alert
            tone="warning"
            title={t("expiredTitle")}
            action={<RenewAccess url={course.renew_url} />}
          >
            {t("expiredText")}
          </Alert>
          {groups.map((group) => (
            <Card key={group.id}>
              <CardHeader>
                <CardHeading>
                  <CardTitle as="h2">{group.title}</CardTitle>
                </CardHeading>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-100">
                  {group.lessons
                    .sort((a, b) => a.sort_order - b.sort_order)
                    .map((lesson) => (
                      <li key={lesson.lesson_id} className="flex flex-wrap items-center justify-between gap-100 rounded-300 bg-canvas p-150">
                        <span className="min-w-0 truncate text-body-m">{lesson.title}</span>
                        <span className="flex items-center gap-100">
                          {lesson.max_score ? (
                            <span className="text-body-s text-text-muted">{t("lessonScore", { score: lesson.score ?? 0, max: lesson.max_score })}</span>
                          ) : null}
                          {lesson.completed ? <Badge tone="success">{t("lessonDone")}</Badge> : <Badge tone="neutral" icon={<Lock />}>{t("lessonLocked")}</Badge>}
                        </span>
                      </li>
                    ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </>
      );
    }
  }

  // Пока договор не принят, база не отдаёт уроки: вместо программы курса показываем договор.
  if (membership.role === "student") {
    const pending = await supabase
      .rpc("pending_agreement", { p_course: course.id })
      .maybeSingle<{ version_id: string; body: string; school_name: string; course_title: string }>();
    if (pending.error) console.error("pending_agreement:", pending.error.code, pending.error.message);
    if (pending.data) {
      return (
        <>
          <Crumbs items={[{ label: t("title"), href: `/${slug}/courses` }, { label: course.title }]} />
          <PageHeader title={course.title} />
          <AgreementAccept
            key={pending.data.version_id}
            body={pending.data.body}
            school={pending.data.school_name}
            course={pending.data.course_title}
            date={new Date().toLocaleDateString(DATE_LOCALES[locale], { timeZone: SCHOOL_TIME_ZONE })}
            defaultName={membership.full_name}
            accept={acceptAgreement.bind(null, slug, course.id, pending.data.version_id)}
          />
        </>
      );
    }
  }
  const { data: agreement } =
    membership.role === "student"
      ? await supabase
          .from("agreement_acceptances")
          .select("id, accepted_at")
          .eq("course_id", course.id)
          .eq("user_id", membership.user_id)
          .maybeSingle()
      : { data: null };

  const modulesResult = await supabase.from("modules").select("*").eq("course_id", course.id).order("sort_order");
  if (modulesResult.error) throw new Error(modulesResult.error.message);
  const modules = modulesResult.data as Module[];
  const lessonsResult = modules.length
    ? await supabase.from("lessons").select("*").in("module_id", modules.map((m) => m.id)).order("sort_order")
    : { data: [], error: null };
  if (lessonsResult.error) throw new Error(lessonsResult.error.message);
  // Ещё не открытые уроки RLS студенту не отдаёт: для списка их названия и даты приходят отдельно.
  const lockedResult = await supabase.rpc("locked_lessons", { p_course: course.id });
  if (lockedResult.error) console.error("locked_lessons:", lockedResult.error.code, lockedResult.error.message);
  const locked = new Map(((lockedResult.data ?? []) as ListedLesson[]).map((l) => [l.id, l]));
  // Админ получает такие уроки и обычным запросом, поэтому объединяем по id.
  const lessons = [...new Map([...(lessonsResult.data as Lesson[]), ...locked.values()].map((l) => [l.id, l])).values()]
    .map((l): ListedLesson => ({ ...l, available_from: locked.get(l.id)?.available_from ?? null }))
    .sort((a, b) => a.sort_order - b.sort_order);

  // Сертификат обычно уже выдан базой; sync нужен тем, кто прошёл курс до его включения.
  let certificate: string | undefined;
  if (membership.role === "student") {
    const own = () =>
      supabase.from("certificates").select("id").eq("course_id", course.id).eq("user_id", membership.user_id).maybeSingle();
    certificate = (await own()).data?.id;
    if (!certificate && course.certificate_enabled) {
      const synced = await supabase.rpc("sync_certificates", { p_course: course.id });
      if (synced.data) certificate = (await own()).data?.id;
    }
  }

  return (
    <>
      <Crumbs items={[{ label: t("title"), href: `/${slug}/courses` }, { label: course.title }]} />
      <PageHeader title={course.title} />
      {!course.is_published ? <Alert tone="warning" title={t("draftNotice")} /> : null}
      {certificate ? (
        <Alert
          tone="success"
          title={t("certificateReady")}
          action={
            <LinkButton href={`/${slug}/certificate/${certificate}`} size="s" direction="forward">
              {t("open")}
            </LinkButton>
          }
        />
      ) : membership.role === "student" && course.certificate_enabled ? (
        <Alert
          tone="neutral"
          title={
            membership.full_name.trim()
              ? t("certificateFinish")
              : t("certificateName")
          }
        />
      ) : null}
      {modules.map((module) => (
        <Card key={module.id}>
          <CardHeader>
            <CardHeading>
              <CardTitle as="h2">{module.title}</CardTitle>
              {module.description ? <CardDescription>{module.description}</CardDescription> : null}
            </CardHeading>
          </CardHeader>
          <CardContent>
            <LessonList
              slug={slug}
              lessons={lessons.filter((l) => l.module_id === module.id)}
              canOpenLocked={can(membership, "content")}
            />
          </CardContent>
        </Card>
      ))}
      {agreement ? (
        <p className="text-body-s text-text-muted">
          {t("agreementAccepted", { date: formatDay(agreement.accepted_at, locale) })}{" "}
          <Link href={`/${slug}/agreement/${agreement.id}`} className="underline">
            {t("open")}
          </Link>
        </p>
      ) : null}
    </>
  );
}
