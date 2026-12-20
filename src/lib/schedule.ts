import type { Locale } from "@/i18n/config";

/** Часовой пояс школы: в нём задают и показывают дату открытия урока (UTC+5 без перехода на летнее время). */
export const SCHOOL_TIME_ZONE = "Asia/Almaty";
const OFFSET = "+05:00";

/** Как язык интерфейса записывать для Intl. */
export const DATE_LOCALES: Record<Locale, string> = { kk: "kk-KZ", ru: "ru-RU", en: "en-GB" };

export const toInstant = (date: string, time: string) => new Date(`${date}T${time}:00${OFFSET}`);

/** «2026-12-20» и «09:00» для полей формы. */
export function toFields(iso: string) {
  const [date, time] = new Date(iso).toLocaleString("sv-SE", { timeZone: SCHOOL_TIME_ZONE }).split(" ");
  return { date, time: time.slice(0, 5) };
}

/** «16 дек., 09:00» в часовом поясе школы. */
export const formatOpening = (iso: string, locale: Locale) =>
  new Date(iso).toLocaleString(DATE_LOCALES[locale], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: SCHOOL_TIME_ZONE,
  });

/** «16 декабря 2026 г.» в часовом поясе школы. */
export const formatDay = (iso: string, locale: Locale) =>
  new Date(iso).toLocaleDateString(DATE_LOCALES[locale], { day: "numeric", month: "long", year: "numeric", timeZone: SCHOOL_TIME_ZONE });

/** Сколько дней осталось до момента, с округлением вверх; ноль и меньше — уже прошёл. */
export const daysLeft = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);

/** Почему студент сейчас не видит урок; null — видит. Подписи — в разделе Schedule. */
export function lessonStatus(lesson: { is_published?: boolean; available_from?: string | null }) {
  if (lesson.is_published === false) return { key: "draft" as const };
  if (lesson.available_from && new Date(lesson.available_from) > new Date()) return { key: "opens" as const, at: lesson.available_from };
  return null;
}

/** Конец выбранного дня («2027-03-12») в часовом поясе школы: доступ действует весь этот день. */
export const endOfDay = (date: string) => toInstant(date, "23:59");

/** Прибавляет месяцы по календарю школы: от 31 января «+1 месяц» — конец февраля, а не март. */
export function addSchoolMonths(from: Date, months: number) {
  const { date, time } = toFields(from.toISOString());
  const [year, month, day] = date.split("-").map(Number);
  const index = month - 1 + months;
  const targetYear = year + Math.floor(index / 12);
  const targetMonth = ((index % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return toInstant(`${targetYear}-${pad(targetMonth + 1)}-${pad(Math.min(day, lastDay))}`, time);
}
