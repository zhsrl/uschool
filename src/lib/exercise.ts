import type messages from "../../messages/ru.json";

/** Названия — в разделе ExerciseTypes файлов сообщений. */
export type ExerciseType = keyof (typeof messages)["ExerciseTypes"];

/** Что не так с черновиком упражнения: текст берётся из раздела ExerciseErrors. */
export type ParseError = { key: keyof (typeof messages)["ExerciseErrors"]; values?: Record<string, string | number> };

/** Тест (тип quiz). Форма совпадает с exercise_contents.content и функциями в базе. */
export type QuizOption = { id: string; text: string; correct: boolean };
export type QuizQuestion = { id: string; text: string; options: QuizOption[] };
export type QuizDraft = { title: string; questions: QuizQuestion[] };

/** То, что видит студент: без отметок о правильности. */
export type Quiz = {
  title: string;
  questions: { id: string; text: string; multiple: boolean; options: { id: string; text: string }[] }[];
  result: QuizResult | null;
};
export type QuizResult = { score: number; max: number };
export type QuizAnswers = Record<string, string[]>;

/** Сданная работа: вопросы и отметки на момент сдачи. */
export type QuizReview = { text: string; ok: boolean; options: { text: string; correct: boolean; chosen: boolean }[] }[];

export const newId = () => crypto.randomUUID();
export const newOption = (): QuizOption => ({ id: newId(), text: "", correct: false });
export const newQuestion = (): QuizQuestion => ({ id: newId(), text: "", options: [newOption(), newOption()] });

const text = (value: unknown) => String(value ?? "").trim();
function parseTitle(value: unknown): { title: string } | { error: ParseError } {
  const title = text(value);
  if (!title) return { error: { key: "titleRequired" } };
  if (title.length > 160) return { error: { key: "titleLong" } };
  return { title };
}

/** Слово из букв: сервер хранит само слово, студент получает только перемешанные буквы. */
export type Word = { id: string; hint: string; word: string };
export type WordsDraft = { title: string; words: Word[] };
export type WordResult = { ok: boolean; given: string };
export type Words = { title: string; words: { id: string; hint: string; letters: string[]; result: WordResult | null }[] };
export type WordsReview = { id: string; hint: string; word: string; given: string; ok: boolean }[];

export const newWord = (): Word => ({ id: newId(), hint: "", word: "" });

export function parseWords(draft: WordsDraft): { content: { words: Word[] }; title: string } | { error: ParseError } {
  const head = parseTitle(draft?.title);
  if ("error" in head) return head;
  if (!Array.isArray(draft.words) || !draft.words.length) return { error: { key: "needWord" } };
  const words: Word[] = [];
  for (const [i, item] of draft.words.entries()) {
    // NFC: «й» из двух символов не должна распасться на две плитки.
    const word = text(item?.word).normalize("NFC");
    const n = i + 1;
    if (!word) return { error: { key: "wordEmpty", values: {n} } };
    if (/\s/.test(word)) return { error: { key: "wordSpaces", values: {n} } };
    if ([...word].length < 2 || [...word].length > 30) return { error: { key: "wordLength", values: {n} } };
    words.push({ id: text(item.id), hint: text(item.hint).slice(0, 200), word });
  }
  return { title: head.title, content: { words } };
}

/** Предложение из слов: порядок хранит сервер, студент получает слова перемешанными. */
export type Sentence = { id: string; words: string[] };
export type SentencesDraft = { title: string; sentences: Sentence[] };
export type SentenceResult = { ok: boolean; given: string[] };
export type Sentences = { title: string; sentences: { id: string; words: string[]; result: SentenceResult | null }[] };
export type SentencesReview = { id: string; words: string[]; given: string[]; ok: boolean }[];

export const newSentence = (): Sentence => ({ id: newId(), words: ["", ""] });

export function parseSentences(draft: SentencesDraft): { content: { sentences: Sentence[] }; title: string } | { error: ParseError } {
  const head = parseTitle(draft?.title);
  if ("error" in head) return head;
  if (!Array.isArray(draft.sentences) || !draft.sentences.length) return { error: { key: "needSentence" } };
  const sentences: Sentence[] = [];
  for (const [i, item] of draft.sentences.entries()) {
    const n = i + 1;
    const words = (Array.isArray(item?.words) ? item.words : []).map((w) => text(w).normalize("NFC"));
    if (words.some((w) => !w)) return { error: { key: "sentenceEmpty", values: {n} } };
    if (words.length < 2 || words.length > 20) return { error: { key: "sentenceLength", values: {n} } };
    if (words.some((w) => w.length > 40)) return { error: { key: "sentenceLong", values: {n} } };
    sentences.push({ id: text(item.id), words });
  }
  return { title: head.title, content: { sentences } };
}

/** Пары слов: студент получает правые слова перемешанными. */
export type Pair = { id: string; left: string; right: string };
export type PairsDraft = { title: string; pairs: Pair[] };
export type Pairs = {
  title: string;
  /** right есть только у подобранных пар; ok — угадана ли с первой попытки. */
  pairs: { id: string; left: string; result: { ok: boolean; right: string | null } | null }[];
  options: string[];
};
export type PairsReview = { id: string; left: string; right: string; given: string; ok: boolean; solved: boolean; tries: number }[];

export const newPair = (): Pair => ({ id: newId(), left: "", right: "" });

export function parsePairs(draft: PairsDraft): { content: { pairs: Pair[] }; title: string } | { error: ParseError } {
  const head = parseTitle(draft?.title);
  if ("error" in head) return head;
  if (!Array.isArray(draft.pairs) || draft.pairs.length < 2) return { error: { key: "needPairs" } };
  if (draft.pairs.length > 20) return { error: { key: "maxPairs" } };
  const pairs: Pair[] = [];
  for (const [i, item] of draft.pairs.entries()) {
    const n = i + 1;
    const left = text(item?.left).normalize("NFC");
    const right = text(item?.right).normalize("NFC");
    if (!left || !right) return { error: { key: "pairEmpty", values: {n} } };
    if (left.length > 80 || right.length > 80) return { error: { key: "pairLong", values: {n} } };
    pairs.push({ id: text(item.id), left, right });
  }
  return { title: head.title, content: { pairs } };
}

/** Слова по колонкам: студент получает слова без связи с колонками. */
export type ColumnWord = { id: string; text: string };
export type Column = { id: string; title: string; words: ColumnWord[] };
export type ColumnsDraft = { title: string; columns: Column[] };
export type Columns = {
  title: string;
  columns: { id: string; title: string }[];
  /** Есть после проверки: column — куда студент положил слово, ok — верно ли. */
  words: { id: string; text: string; result: { ok: boolean; column: string | null } | null }[];
};
export type ColumnsReview = { id: string; word: string; column: string; given: string; ok: boolean }[];
export type ColumnResult = { id: string; column: string; ok: boolean };

export const newColumn = (): Column => ({ id: newId(), title: "", words: [] });
export const newColumnWord = (): ColumnWord => ({ id: newId(), text: "" });

export function parseColumns(draft: ColumnsDraft): { content: { columns: Column[] }; title: string } | { error: ParseError } {
  const head = parseTitle(draft?.title);
  if ("error" in head) return head;
  if (!Array.isArray(draft.columns) || draft.columns.length < 2) return { error: { key: "needColumns" } };
  if (draft.columns.length > 10) return { error: { key: "maxColumns" } };
  const columns: Column[] = [];
  const titles = new Set<string>();
  const seen = new Set<string>();
  for (const [i, item] of draft.columns.entries()) {
    const n = i + 1;
    const title = text(item?.title).normalize("NFC");
    if (!title) return { error: { key: "columnEmpty", values: {n} } };
    if (title.length > 60) return { error: { key: "columnLong", values: {n} } };
    if (titles.has(title.toLowerCase())) return { error: { key: "columnTaken", values: {n} } };
    titles.add(title.toLowerCase());

    const words = (Array.isArray(item.words) ? item.words : []).map((w) => ({ id: text(w?.id), text: text(w?.text).normalize("NFC") }));
    if (!words.length) return { error: { key: "columnNoWords", values: {n} } };
    for (const word of words) {
      if (!word.id || !word.text) return { error: { key: "columnEmptyWord", values: {n} } };
      if (word.text.length > 60) return { error: { key: "columnWordLong", values: {n} } };
      // Одинаковые слова студент не различит: одно из них считалось бы ошибкой.
      if (seen.has(word.text.toLowerCase())) return { error: { key: "duplicateWord", values: { word: word.text } } };
      seen.add(word.text.toLowerCase());
    }
    columns.push({ id: text(item.id), title, words });
  }
  if (seen.size > 100) return { error: { key: "maxWords" } };
  return { title: head.title, content: { columns } };
}

/** Пропуски в тексте: слово для пропуска пишется в квадратных скобках. */
export type GapsDraft = { title: string; text: string };
export type GapResult = { given: string; ok: boolean };
export type Gaps = { title: string; parts: string[]; options: string[]; result: GapResult[] | null };
export type GapsReview = { word: string; given: string; ok: boolean }[];

/** «Я [люблю] тебя» → части текста ["Я ", " тебя"] и слова ["люблю"]. */
export function splitGaps(source: string) {
  const pieces = source.split(/\[([^[\]]*)\]/);
  return {
    parts: pieces.filter((_, i) => i % 2 === 0),
    gaps: pieces.filter((_, i) => i % 2 === 1).map((word) => word.trim()),
  };
}

export function parseGaps(draft: GapsDraft): { content: { text: string; parts: string[]; gaps: string[] }; title: string } | { error: ParseError } {
  const head = parseTitle(draft?.title);
  if ("error" in head) return head;
  const source = text(draft.text).replace(/\r\n/g, "\n").normalize("NFC");
  if (!source) return { error: { key: "needText" } };
  if (source.length > 5000) return { error: { key: "textLong" } };
  const { parts, gaps } = splitGaps(source);
  if (parts.some((part) => /[[\]]/.test(part))) return { error: { key: "brackets" } };
  if (!gaps.length) return { error: { key: "needGap" } };
  if (gaps.length > 50) return { error: { key: "maxGaps" } };
  if (gaps.some((word) => !word)) return { error: { key: "emptyBrackets" } };
  if (gaps.some((word) => word.length > 60)) return { error: { key: "gapLong" } };
  return { title: head.title, content: { text: source, parts, gaps } };
}

/** Ложь или истина: answer пуст, пока админ не отметил правильный вариант. */
export type Statement = { id: string; text: string; answer: boolean | null };
export type TrueFalseDraft = { title: string; statements: Statement[] };
export type StatementResult = { given: boolean; ok: boolean };
export type TrueFalse = { title: string; statements: { id: string; text: string; result: StatementResult | null }[] };
export type TrueFalseReview = { id: string; text: string; answer: boolean; given: boolean; ok: boolean }[];

export const newStatement = (): Statement => ({ id: newId(), text: "", answer: null });

export function parseTrueFalse(draft: TrueFalseDraft): { content: { statements: Statement[] }; title: string } | { error: ParseError } {
  const head = parseTitle(draft?.title);
  if ("error" in head) return head;
  if (!Array.isArray(draft.statements) || !draft.statements.length) return { error: { key: "needStatement" } };
  if (draft.statements.length > 50) return { error: { key: "maxStatements" } };
  const statements: Statement[] = [];
  for (const [i, item] of draft.statements.entries()) {
    const n = i + 1;
    const statement = text(item?.text);
    if (!statement) return { error: { key: "statementEmpty", values: {n} } };
    if (statement.length > 300) return { error: { key: "statementLong", values: {n} } };
    if (typeof item.answer !== "boolean") return { error: { key: "statementAnswer", values: {n} } };
    statements.push({ id: text(item.id), text: statement, answer: item.answer });
  }
  return { title: head.title, content: { statements } };
}

/** Сочинение: проверяет преподаватель, score пуст до проверки. */
export type EssayDraft = { title: string; prompt: string };
export type EssayResult = { text: string; comment: string | null; score: number | null; max: number };
export type Essay = { title: string; prompt: string; result: EssayResult | null };
export type EssayReview = { text: string; comment: string | null }[];
export const ESSAY_LIMIT = 10000;
export const countWords = (value: string) => value.split(/\s+/).filter((part) => /[\p{L}\p{N}]/u.test(part)).length;

export function parseEssay(draft: EssayDraft): { content: { prompt: string }; title: string } | { error: ParseError } {
  const head = parseTitle(draft?.title);
  if ("error" in head) return head;
  const prompt = text(draft.prompt);
  if (prompt.length > 2000) return { error: { key: "promptLong" } };
  return { title: head.title, content: { prompt } };
}

/** Приводит присланное из браузера к чистому виду или говорит, что не так. */
export function parseQuiz(draft: QuizDraft): { content: { questions: QuizQuestion[] }; title: string } | { error: ParseError } {
  const head = parseTitle(draft?.title);
  if ("error" in head) return head;
  if (!Array.isArray(draft.questions) || !draft.questions.length) return { error: { key: "needQuestion" } };

  const questions: QuizQuestion[] = [];
  for (const [i, question] of draft.questions.entries()) {
    const n = i + 1;
    const options = (Array.isArray(question?.options) ? question.options : []).map((o) => ({
      id: text(o?.id),
      text: text(o?.text),
      correct: o?.correct === true,
    }));
    if (!text(question?.text)) return { error: { key: "questionEmpty", values: {n} } };
    if (options.length < 2) return { error: { key: "questionOptions", values: {n} } };
    if (options.some((o) => !o.id || !o.text)) return { error: { key: "questionEmptyOption", values: {n} } };
    if (!options.some((o) => o.correct)) return { error: { key: "questionCorrect", values: {n} } };
    questions.push({ id: text(question.id), text: text(question.text), options });
  }
  return { title: head.title, content: { questions } };
}
