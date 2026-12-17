import type { Locale } from "@/i18n/config";
import { DATE_LOCALES } from "@/lib/schedule";
import type { Course, Lesson, Module } from "@/lib/types";

export type LessonProgress = {
  user_id: string;
  lesson_id: string;
  position_seconds: number;
  duration_seconds: number;
  completed_at: string | null;
  updated_at: string;
};

export type CourseProgress = {
  course: Course;
  done: number;
  total: number;
  /** Урок, на котором студент был последним. */
  last: { module: Module; lesson: Lesson; row: LessonProgress } | null;
  modules: { module: Module; lessons: { lesson: Lesson; row: LessonProgress | undefined }[] }[];
};

/** Сводка по курсу для одного студента. `rows` — только его строки, модули и уроки уже отсортированы. */
export function courseProgress(course: Course, modules: Module[], lessons: Lesson[], rows: LessonProgress[]): CourseProgress {
  const byLesson = new Map(rows.map((row) => [row.lesson_id, row]));
  const result: CourseProgress = { course, done: 0, total: 0, last: null, modules: [] };
  for (const courseModule of modules.filter((m) => m.course_id === course.id)) {
    const items = lessons
      .filter((lesson) => lesson.module_id === courseModule.id)
      .map((lesson) => ({ lesson, row: byLesson.get(lesson.id) }));
    for (const { lesson, row } of items) {
      result.total += 1;
      if (row?.completed_at) result.done += 1;
      if (row && (!result.last || row.updated_at > result.last.row.updated_at)) {
        result.last = { module: courseModule, lesson, row };
      }
    }
    result.modules.push({ module: courseModule, lessons: items });
  }
  return result;
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export const when = (iso: string, locale: Locale) =>
  new Date(iso).toLocaleString(DATE_LOCALES[locale], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Almaty" });
