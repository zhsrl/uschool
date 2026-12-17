"use client";

import { useTranslations } from "next-intl";
import { cva } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode, useId } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui progress

// Спека: ./progress.component.md. Полоса на дорожке sunken; заливка primary или success.

export const progressFill = cva("progress-fill h-full rounded-full motion-reduce:transition-none", {
  variants: {
    tone: {
      neutral: "bg-primary",
      success: "bg-success",
    },
  },
  defaultVariants: { tone: "neutral" },
});

/** Подпись обязательна: видимая label или aria-label, если подпись уже стоит рядом (заголовок карточки). */
type LabelProps =
  | { label: ReactNode; "aria-label"?: never }
  | { label?: never; "aria-label": string };

type DivProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "aria-label">;

export type ProgressProps = DivProps &
  LabelProps & {
    /** Сколько сделано: от 0 до max. Значения за пределами обрезаются. */
    value: number;
    /** Сколько всего. 100 — проценты («45 %»), другое число — штуки («7 из 20»). */
    max?: number;
    /** neutral — обычный ход дела; success — цель достигнута или всё идёт хорошо. */
    tone?: "neutral" | "success";
    /** Текст справа над полосой. По умолчанию «7 из 20» или «45 %»; false — без текста. */
    valueLabel?: ReactNode | false;
  };

/** Текст значения по умолчанию: проценты при max=100, иначе «N из M». */
export function formatProgress(value: number, max: number, of = (v: number, m: number) => `${v} из ${m}`): string {
  if (max === 100) return `${Math.round(value)} %`;
  return of(value, max);
}

export const Progress = forwardRef<HTMLDivElement, ProgressProps>(function Progress(props: ProgressProps, ref) {
  const t = useTranslations("Ui");
  const { label, value, max = 100, tone = "neutral", valueLabel, className, "aria-label": ariaLabel, ...rest } = props;
  const labelId = useId();
  const safeMax = max > 0 ? max : 100;
  const current = Math.min(Math.max(value, 0), safeMax);
  const percent = (current / safeMax) * 100;
  const text = formatProgress(current, safeMax, (v, m) => t("progressOf", { value: v, max: m }));
  const shownValue = valueLabel === false ? null : (valueLabel ?? text);

  return (
    <div ref={ref} className={cn("flex w-full flex-col gap-100", className)} {...rest}>
      {label != null || shownValue != null ? (
        <div className="flex items-baseline justify-between gap-200">
          {label != null ? (
            <span id={labelId} className="min-w-0 text-label-m text-text">
              {label}
            </span>
          ) : (
            <span />
          )}
          {shownValue != null ? (
            <span aria-hidden="true" className="shrink-0 text-body-s text-text-muted tabular-nums">
              {shownValue}
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-labelledby={label != null ? labelId : undefined}
        aria-label={label != null ? undefined : ariaLabel}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={current}
        aria-valuetext={text}
        className="h-100 w-full overflow-hidden rounded-full bg-sunken"
      >
        <div className={progressFill({ tone })} style={{ "--progress": `${percent}%` }} />
      </div>
    </div>
  );
});
