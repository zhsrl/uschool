import { useTranslations } from "next-intl";
import { Fragment, type ReactNode } from "react";
import { Check, ChevronDown, ClipboardList, X } from "lucide-react";
import { ConfirmButton } from "@/components/app/admin-controls";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { type TrueFalseReview } from "@/lib/exercise";
import type { ColumnsReview, GapsReview, PairsReview, QuizReview, SentencesReview, WordsReview } from "@/lib/exercise";
import type { ActionResult } from "@/lib/types";

export type AnswerItem = {
  id: string;
  name: string;
  email: string;
  /** null — ждёт проверки преподавателя. */
  score: number | null;
  max: number;
  date: string;
  /** Что именно ответил: QuizDetails или WordsDetails. */
  details: ReactNode;
  /** «отвечено 1 из 3», если упражнение пройдено не до конца. */
  progress?: string;
  reset: () => Promise<ActionResult>;
};

/** Кто сдал, на сколько баллов и что именно отметил. */
export function ExerciseAnswers({ items }: { items: AnswerItem[] }) {
  const t = useTranslations("Answers");
  if (!items.length) {
    return (
      <Card>
        <EmptyState size="s" title={t("emptyTitle")} description={t("emptyText")} icon={<ClipboardList />} />
      </Card>
    );
  }
  return (
    <Card>
      <ul className="flex flex-col gap-100">
        {items.map((item) => (
          <li key={item.id}>
            <details className="group rounded-300 bg-canvas">
              <summary className="flex cursor-pointer list-none items-center gap-150 p-150">
                {/* Аватар: первая буква имени. */}
                <span aria-hidden="true" className="flex size-500 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-title-m text-accent-text">
                  {Array.from(item.name.trim())[0]?.toUpperCase()}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body-m">{item.name}</span>
                  <span className="truncate text-body-s text-text-muted">{[item.email, item.date, item.progress].filter(Boolean).join(" · ")}</span>
                </span>
                {item.score === null ? (
                  <Badge tone="warning">{t("unchecked")}</Badge>
                ) : (
                  <Badge tone={item.score === item.max ? "success" : "neutral"}>{t("score", { score: item.score, max: item.max })}</Badge>
                )}
                <ChevronDown aria-hidden="true" className="size-250 shrink-0 text-text-muted group-open:rotate-180" />
              </summary>
              <div className="flex flex-col items-start gap-200 p-150">
                {item.details}
                <ConfirmButton
                  variant="secondary"
                  label={t("retake")}
                  title={t("resetTitle", { name: item.name })}
                  description={t("resetText")}
                  action={item.reset}
                />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function QuizDetails({ review }: { review: QuizReview }) {
  const t = useTranslations("Answers");
  return (
    <ol className="flex w-full flex-col gap-200">
      {review.map((question, i) => (
        <li key={i} className="flex flex-col gap-100">
          <p className="text-label-m text-text">
            {i + 1}. {question.text} — {question.ok ? t("right") : t("wrong")}
          </p>
          <ul className="flex flex-col gap-050">
            {question.options.map((option, n) => (
              <li key={n} className="flex items-center gap-100 text-body-m">
                <span className="size-250 shrink-0">
                  {option.chosen ? (
                    option.correct ? (
                      <Check aria-label={t("chosenRight")} className="size-250 text-success" />
                    ) : (
                      <X aria-label={t("chosenWrong")} className="size-250 text-error" />
                    )
                  ) : null}
                </span>
                <span className={option.chosen ? "text-text" : "text-text-muted"}>{option.text}</span>
                {option.correct && !option.chosen ? <Badge tone="neutral">{t("rightAnswer")}</Badge> : null}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export function WordsDetails({ review }: { review: WordsReview }) {
  const t = useTranslations("Answers");
  return (
    <ol className="flex w-full flex-col gap-100">
      {review.map((item, i) => (
        <li key={item.id} className="flex flex-wrap items-center gap-100 text-body-m">
          {item.ok ? (
            <Check aria-label={t("rightLabel")} className="size-250 shrink-0 text-success" />
          ) : (
            <X aria-label={t("wrongLabel")} className="size-250 shrink-0 text-error" />
          )}
          <span className="text-text">{`${i + 1}. ${item.given}`}</span>
          {item.ok ? null : <Badge tone="neutral">{t("correctly", { value: item.word })}</Badge>}
          {item.hint ? <span className="text-text-muted">{item.hint}</span> : null}
        </li>
      ))}
    </ol>
  );
}

export function SentencesDetails({ review }: { review: SentencesReview }) {
  const t = useTranslations("Answers");
  return (
    <ol className="flex w-full flex-col gap-150">
      {review.map((item, i) => (
        <li key={item.id} className="flex items-start gap-100 text-body-m">
          {item.ok ? (
            <Check aria-label={t("rightLabel")} className="size-250 shrink-0 text-success" />
          ) : (
            <X aria-label={t("wrongLabel")} className="size-250 shrink-0 text-error" />
          )}
          <span className="flex min-w-0 flex-col">
            <span className="text-text">{`${i + 1}. ${item.given.join(" ")}`}</span>
            {item.ok ? null : <span className="text-text-muted">{t("correctly", { value: item.words.join(" ") })}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function PairsDetails({ review }: { review: PairsReview }) {
  const t = useTranslations("Answers");
  return (
    <ol className="flex w-full flex-col gap-100">
      {review.map((item, i) => (
        <li key={item.id} className="flex items-start gap-100 text-body-m">
          {item.ok ? (
            <Check aria-label={t("firstTry")} className="size-250 shrink-0 text-success" />
          ) : (
            <X aria-label={t("notFirstTry")} className="size-250 shrink-0 text-error" />
          )}
          <span className="flex min-w-0 flex-col">
            <span className="text-text">{`${i + 1}. ${item.left} — ${item.right}`}</span>
            {item.ok ? null : (
              <span className="text-text-muted">
                {`${t("firstChosen", { value: item.given })} · ${item.solved ? t("tries", { count: item.tries }) : t("unsolved")}`}
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function ColumnsDetails({ review }: { review: ColumnsReview }) {
  const t = useTranslations("Answers");
  return (
    <ol className="flex w-full flex-col gap-100">
      {review.map((item, i) => (
        <li key={item.id} className="flex items-start gap-100 text-body-m">
          {item.ok ? (
            <Check aria-label={t("rightLabel")} className="size-250 shrink-0 text-success" />
          ) : (
            <X aria-label={t("wrongLabel")} className="size-250 shrink-0 text-error" />
          )}
          <span className="flex min-w-0 flex-col">
            <span className="text-text">{`${i + 1}. ${item.word} — ${item.column}`}</span>
            {item.ok ? null : <span className="text-text-muted">{t("placedIn", { column: item.given })}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Ответ прямо в тексте: верные слова с галочкой, ошибки с крестиком и правильным словом рядом. */
export function GapsDetails({ review, parts, gaps }: { review: GapsReview; parts?: string[]; gaps?: string[] }) {
  const t = useTranslations("Answers");
  // Если упражнение с тех пор переписали, старый ответ в новый текст не вставляем — только список слов.
  const fits = parts?.length === review.length + 1 && review.every((item, i) => item.word === gaps?.[i]);

  const answer = (item: GapsReview[number]) => (
    <>
      <span
        className={`inline-flex items-center gap-050 rounded-200 px-100 py-050 align-middle ${
          item.ok ? "bg-accent-subtle text-accent-text" : "bg-canvas text-error inset-ring inset-ring-error"
        }`}
      >
        {item.ok ? <Check aria-label={t("rightLabel")} className="size-200 shrink-0" /> : <X aria-label={t("wrongLabel")} className="size-200 shrink-0" />}
        {item.given}
      </span>
      {item.ok ? null : <span className="text-text-muted">{` (${t("correctly", { value: item.word })})`}</span>}
    </>
  );

  if (fits) {
    return (
      <div className="w-full text-body-l wrap-break-word whitespace-pre-wrap text-text">
        {parts.map((part, i) => (
          <Fragment key={i}>
            {part}
            {i < review.length ? <span className="my-050 inline-block">{answer(review[i])}</span> : null}
          </Fragment>
        ))}
      </div>
    );
  }
  return (
    <ol className="flex w-full flex-col gap-100">
      {review.map((item, i) => (
        <li key={i} className="text-body-m">{answer(item)}</li>
      ))}
    </ol>
  );
}

export function TrueFalseDetails({ review }: { review: TrueFalseReview }) {
  const t = useTranslations("Answers");
  const tPlayer = useTranslations("Player");
  const answerLabel = (value: boolean) => tPlayer(value ? "true" : "false");
  return (
    <ol className="flex w-full flex-col gap-100">
      {review.map((item, i) => (
        <li key={item.id} className="flex items-start gap-100 text-body-m">
          {item.ok ? (
            <Check aria-label={t("rightLabel")} className="size-250 shrink-0 text-success" />
          ) : (
            <X aria-label={t("wrongLabel")} className="size-250 shrink-0 text-error" />
          )}
          <span className="flex min-w-0 flex-col">
            <span className="wrap-break-word text-text">{`${i + 1}. ${item.text}`}</span>
            <span className="text-text-muted">
              {`${t("answered", { value: answerLabel(item.given) })}${item.ok ? "" : ` · ${t("correctly", { value: answerLabel(item.answer) })}`}`}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
