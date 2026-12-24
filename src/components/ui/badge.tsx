import { cva } from "class-variance-authority";
import { BadgeCheck, CircleAlert, CircleDashed, Clock, Flame, Info, Sparkles } from "lucide-react";
import { type ComponentProps, forwardRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui badge

// Спека: ./badge.component.md. Статус — чип *-subtle с текстом того же оттенка и значком.
// Изменён под референс владельца: при обновлении из registry не перезаписывать. Цвета тёмной темы — styles/iminovart/badge.css.
// Варианта accent нет: акцент на статусе невозможен по типу (DESIGN.md, Colors).

export const badgeVariants = cva(
  "inline-flex h-350 w-fit max-w-full shrink-0 items-center gap-100 rounded-100 px-100 text-label-m whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "bg-sunken text-text-muted",
        success: "bg-success-subtle text-success",
        warning: "bg-warning-subtle text-warning",
        error: "bg-error-subtle text-error",
        info: "bg-info-subtle text-info",
        peach: "bg-tag-peach-subtle text-tag-peach",
        lilac: "bg-tag-lilac-subtle text-tag-lilac",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type BadgeTone = "neutral" | "success" | "warning" | "error" | "info" | "peach" | "lilac";

const ICONS: Record<BadgeTone, ReactNode> = {
  neutral: <CircleDashed />,
  success: <BadgeCheck />,
  warning: <Clock />,
  error: <CircleAlert />,
  info: <Info />,
  peach: <Flame />,
  lilac: <Sparkles />,
};

export type BadgeProps = Omit<ComponentProps<"span">, "children"> & {
  /** Статусы: success, warning, error, info, neutral. Теги и категории: peach, lilac, neutral. */
  tone?: BadgeTone;
  /** Значок слева. По умолчанию — по tone; свой задают, когда смысл точнее (черновик, пауза); false — без значка. */
  icon?: ReactNode | false;
  /** Одно-два слова: «Оплачен», «Ждёт отправки». */
  children: ReactNode;
  /** Блик (#15): светлая полоса медленно проходит по бейджу. Для одного бейджа на экране: «Новинка», скидка. */
  shine?: boolean;
  /** Луч по контуру (#15): зелёный блик бегает по рамке. Для «Pro» в меню или на прайсинге. */
  beam?: boolean;
};

/** Пастельный чип статуса или тега. Цвет — не единственный носитель смысла: текст обязателен. */
export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge({ tone = "neutral", icon, shine = false, beam = false, className, children, ...props }: BadgeProps, ref) {
  return (
    <span className={cn(badgeVariants({ tone }), shine && "shine before:animate-shine-loop", beam && "beam", className)} data-slot="badge" data-tone={tone} ref={ref} {...props}>
      {icon !== false && (
        <span aria-hidden="true" className="inline-flex size-200 shrink-0 *:size-full">
          {icon ?? ICONS[tone]}
        </span>
      )}
      <span className="truncate">{children}</span>
    </span>
  );
});

export type CounterProps = Omit<ComponentProps<"span">, "children"> & {
  /** Число. 0 не показывается: счётчик без событий не нужен. */
  value: number;
  /** Больше max — «99+». */
  max?: number;
  /** Что считаем, для скринридера: «непрочитанных». Число без подписи читается как «3». */
  label?: string;
};

const counterFormat = new Intl.NumberFormat("ru-RU");

/** Счётчик — primary, не accent и не пастель (DESIGN.md: «Счётчики — primary»). */
export const Counter = forwardRef<HTMLSpanElement, CounterProps>(function Counter({ value, max = 99, label, className, ...props }: CounterProps, ref) {
  if (value <= 0) return null;
  const text = value > max ? `${counterFormat.format(max)}+` : counterFormat.format(value);
  return (
    // Новое значение — короткий «подскок» (#15): key пересоздаёт элемент, анимация играет заново.
    <span
      key={text}
      className={cn(
        "inline-flex h-250 min-w-250 shrink-0 animate-bump items-center justify-center rounded-full bg-primary px-050 text-label-s tabular-nums text-on-primary",
        className,
      )}
      ref={ref}
      {...props}
    >
      {text}
      {label && <span className="sr-only"> {label}</span>}
    </span>
  );
});
