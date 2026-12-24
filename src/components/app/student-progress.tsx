import { useLocale, useTranslations } from "next-intl";
import { ChartPie, ChevronDown } from "lucide-react";
import { Section } from "@/components/app/section";
import { Badge } from "@/components/ui/badge";
import { CardInset } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { clock, when, type CourseProgress, type LessonProgress } from "@/lib/progress";

function Status({ row }: { row: LessonProgress | undefined }) {
  const t = useTranslations("Progress");
  if (!row) return <Badge>{t("notStarted")}</Badge>;
  if (row.completed_at) return <Badge tone="success">{t("completed")}</Badge>;
  return <Badge tone="warning" icon={<ChartPie />}>{t("started")}</Badge>;
}

/** Где студент остановился и что уже прошёл — по каждому открытому курсу. */
export function StudentProgress({ courses, failed }: { courses: CourseProgress[]; failed: boolean }) {
  const t = useTranslations("Progress");
  const locale = useLocale();
  const stopped = (row: LessonProgress) =>
    row.duration_seconds ? t("stopped", { position: clock(row.position_seconds), duration: clock(row.duration_seconds) }) : null;
  return (
    <Section title={t("title")}>
      {failed ? <p className="text-body-m text-text-muted">{t("failed")}</p> : null}
      {courses.length ? null : <p className="text-body-m text-text-muted">{t("noCourses")}</p>}
      {courses.map(({ course, done, total, last, modules }) => (
        <CardInset key={course.id}>
          <div className="flex flex-col gap-150">
            <Progress label={course.title} value={done} max={total || 1} valueLabel={t("lessons", { done, total })} />
            <p className="text-body-s text-text-muted">
              {last
                ? [t("stoppedAt", { module: last.module.title, lesson: last.lesson.title }), stopped(last.row), when(last.row.updated_at, locale)]
                    .filter(Boolean)
                    .join(" · ")
                : t("notOpened")}
            </p>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-100 rounded-200 text-label-m [&::-webkit-details-marker]:hidden">
                {t("allLessons")}
                <ChevronDown aria-hidden="true" className="size-250 transition duration-200 ease-100 group-open:rotate-180" />
              </summary>
              <div className="flex flex-col gap-150 pt-150">
                {modules.map(({ module: courseModule, lessons }) => (
                  <div key={courseModule.id} className="flex flex-col gap-100">
                    <h3 className="text-label-m text-text-muted">{courseModule.title}</h3>
                    <ul className="flex flex-col gap-100">
                      {lessons.map(({ lesson, row }) => (
                        <li key={lesson.id} className="flex items-center justify-between gap-150">
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate text-body-m">{lesson.title}</span>
                            {row ? (
                              <span className="text-body-s text-text-muted">
                                {[stopped(row), when(row.updated_at, locale)].filter(Boolean).join(" · ")}
                              </span>
                            ) : null}
                          </span>
                          <Status row={row} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          </div>
        </CardInset>
      ))}
    </Section>
  );
}
