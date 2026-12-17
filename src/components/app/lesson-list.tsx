import { useLocale, useTranslations } from "next-intl";
import { Lock, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { formatOpening } from "@/lib/schedule";

export type ListedLesson = {
  id: string;
  module_id: string;
  title: string;
  sort_order: number;
  cover_url: string | null;
  /** Заполнено, только пока урок закрыт. */
  available_from: string | null;
};

export function LessonList({
  slug,
  lessons,
  canOpenLocked,
}: {
  slug: string;
  lessons: ListedLesson[];
  /** Админу закрытый урок показываем так же, как студенту, но открыть он может. */
  canOpenLocked: boolean;
}) {
  const t = useTranslations("LessonList");
  const locale = useLocale();
  if (!lessons.length) return <p className="text-body-m text-text-muted">{t("soon")}</p>;
  return (
    <ol className="flex flex-col gap-100">
      {lessons.map((lesson, index) => {
        const locked = lesson.available_from;
        const row = (
          <>
            <span className="relative flex h-600 w-800 shrink-0 items-center justify-center overflow-hidden rounded-200 bg-sunken text-text-muted">
              {lesson.cover_url ? (
                <Image src={lesson.cover_url} alt="" fill unoptimized className="object-cover" />
              ) : locked ? null : (
                <Play aria-hidden="true" className="size-250" />
              )}
              {locked ? (
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex size-400 items-center justify-center rounded-full bg-island text-text">
                    <Lock aria-hidden="true" className="size-200" />
                  </span>
                </span>
              ) : null}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className={`text-body-m ${locked ? "text-text-muted" : ""}`}>
                {index + 1}. {lesson.title}
              </span>
              {locked ? (
                <span className="text-body-s text-text-muted">
                  <span className="sr-only">{t("locked")} </span>
                  {t("opens", { date: formatOpening(locked, locale) })}
                </span>
              ) : null}
            </span>
          </>
        );
        const look = "flex items-center gap-150 rounded-300 bg-canvas p-100";
        return (
          <li key={lesson.id}>
            {locked && !canOpenLocked ? (
              <div className={look}>{row}</div>
            ) : (
              <Link href={`/${slug}/lessons/${lesson.id}`} className={`${look} hover:bg-hover`}>
                {row}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
