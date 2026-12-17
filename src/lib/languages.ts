/** Языки курса. Набор кодов повторён в проверке колонки courses.language; названия — в разделе CourseLanguages. */
export const LANGUAGES = ["kk", "ru", "en", "ar", "zh", "ko"] as const;

export type Language = (typeof LANGUAGES)[number];

export const isLanguage = (value: string): value is Language => (LANGUAGES as readonly string[]).includes(value);
