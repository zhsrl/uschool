"use client";

import { useTranslations } from "next-intl";
import { cva } from "class-variance-authority";
import { X } from "lucide-react";
import { type ChangeEvent, forwardRef, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import { IconButton } from "@/components/ui/icon-button";

// @iminovart/ui input

// Спека: ./input.component.md. Поле — углубление в острове: фон canvas, без обводки.

/**
 * Поверхность поля — общая с триггером Select: фон, hover, фокус (кольцо из базового слоя на всём поле),
 * ошибка по aria-invalid (ставит сам компонент или FormField), disabled.
 */
export const fieldSurface = cva(
  [
    "flex w-full min-w-0 items-center bg-canvas text-text transition duration-200 ease-100",
    "hover:bg-sunken",
    "focus-within:bg-island focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-text",
    // Мягкое кольцо фокуса (#15): светло-зелёный ореол вырастает вокруг обводки за 200ms.
    "ring-0 ring-accent-subtle focus-within:ring-6",
    // Ошибка — только внутренняя обводка error, фон остаётся обычным (красный фон — перебор).
    "has-aria-invalid:inset-ring has-aria-invalid:inset-ring-error",
    "has-disabled:cursor-not-allowed has-disabled:opacity-40 has-disabled:hover:bg-canvas",
  ],
  {
    variants: {
      size: {
        // На мобилке (до bp-200) S отрисовывается как M; текст 17px, чтобы iOS не увеличивал страницу.
        s: "h-500 gap-100 rounded-200 px-200 text-body-l bp-200:h-400 bp-200:rounded-100 bp-200:px-150 bp-200:text-body-m",
        m: "h-500 gap-100 rounded-200 px-200 text-body-l bp-200:text-body-m",
      },
    },
    defaultVariants: { size: "m" },
  },
);

const iconVariants = cva("inline-flex shrink-0 text-text-muted *:size-full", {
  variants: { size: { s: "size-250 bp-200:size-200", m: "size-250" } },
});

type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "type" | "prefix">;

export type InputProps = NativeProps & {
  /** m — формы и острова; s — плотные места на desktop (тулбар таблицы). Числовой size нативного input не принимается. */
  size?: "s" | "m";
  type?: "text" | "email" | "password" | "number" | "search" | "tel" | "url" | "date";
  /** Иконка смысла поля слева: лупа у поиска, конверт у email. Справа иконок нет. */
  iconStart?: ReactNode;
  /** Текст перед значением внутри поля: «от», «$». Приглушённый, не стирается и не попадает в значение. */
  prefix?: ReactNode;
  /** Единица после значения у правого края: «%», «дн.», «₸». Приглушённая, не стирается и не попадает в значение. */
  suffix?: ReactNode;
  /** Кнопка «Очистить» справа, когда в поле есть текст. Для поиска и фильтров. */
  clearable?: boolean;
  /**
   * Сменяющиеся подсказки в пустом поле (обычно поиск): примеры уезжают вверх по очереди, раз в 3 с.
   * Пока поле в фокусе или заполнено — не меняются. При prefers-reduced-motion показывается первая.
   */
  placeholders?: string[];
  /** Состояние ошибки. Внутри FormField ставится само из error. */
  invalid?: boolean;
};

/** Ошибка: проп invalid или aria-invalid от FormField ("false" и false — не ошибка). */
export function isInvalid(invalid: boolean, ariaInvalid: unknown): boolean {
  return invalid || (ariaInvalid !== undefined && ariaInvalid !== false && ariaInvalid !== "false");
}

/** Меняет значение так, чтобы React (и управляемое поле) получил обычное событие ввода. */
function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(props: InputProps, ref) {
  const t = useTranslations("Ui");
  const {
    size = "m",
    type = "text",
    iconStart,
    prefix,
    suffix,
    clearable = false,
    invalid = false,
    placeholders,
    className,
    onChange,
    onKeyDown,
    onFocus,
    onBlur,
    ...rest
  } = props;
  const inner = useRef<HTMLInputElement | null>(null);
  const controlled = rest.value !== undefined;
  const [uncontrolledFilled, setUncontrolledFilled] = useState(() => String(rest.defaultValue ?? "") !== "");
  const filled = controlled ? String(rest.value ?? "") !== "" : uncontrolledFilled;

  const setRef = (node: HTMLInputElement | null) => {
    inner.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };

  const clear = () => {
    if (!inner.current) return;
    setNativeValue(inner.current, "");
    inner.current.focus();
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (!controlled) setUncontrolledFilled(event.target.value !== "");
    onChange?.(event);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (!event.defaultPrevented && event.key === "Escape" && type === "search" && filled) {
      event.preventDefault();
      clear();
    }
  };

  const reducedMotion = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const [phIndex, setPhIndex] = useState(0);
  const cycling = !!placeholders && placeholders.length > 1;
  const paused = filled || focused || reducedMotion;
  useEffect(() => {
    if (!cycling || paused) return;
    const timer = setInterval(() => setPhIndex((i) => (i + 1) % placeholders.length), 3000);
    return () => clearInterval(timer);
  }, [cycling, paused, placeholders?.length]);
  const placeholderText = placeholders?.[phIndex % (placeholders?.length || 1)];

  // Префикс и суффикс читаются скринридером как описание поля: «Порог, 20, процентов».
  const affixId = useId();
  const describedBy =
    [rest["aria-describedby"], prefix != null && `${affixId}-prefix`, suffix != null && `${affixId}-suffix`].filter(Boolean).join(" ") ||
    undefined;

  const showClear = clearable && filled && !rest.disabled && !rest.readOnly;

  return (
    // Клик по иконке или пустому месту поля ставит фокус в input.
    <div
      className={cn(fieldSurface({ size }), rest.readOnly && "hover:bg-canvas", className)}
      onPointerDown={(event) => {
        if (event.target !== inner.current && !(event.target as HTMLElement).closest("button")) {
          event.preventDefault();
          inner.current?.focus();
        }
      }}
    >
      {iconStart ? (
        <span aria-hidden="true" className={iconVariants({ size })}>
          {iconStart}
        </span>
      ) : null}
      {prefix != null ? (
        <span id={`${affixId}-prefix`} aria-hidden="true" className="shrink-0 whitespace-nowrap text-text-muted">
          {prefix}
        </span>
      ) : null}
      <span className="relative flex h-full w-full min-w-0 items-center overflow-hidden">
      {placeholders && !filled ? (
        <span
          key={phIndex}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 flex animate-roll-in-up items-center truncate text-text-subtle"
        >
          {placeholderText}
        </span>
      ) : null}
      <input
        ref={setRef}
        type={type}
        placeholder={placeholderText}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        className={cn(
          "h-full w-full min-w-0 bg-transparent outline-none placeholder:text-text-subtle disabled:cursor-not-allowed",
          placeholders && "placeholder:text-transparent",
          // Без стрелок-счётчиков браузера у type="number" и без своего крестика у type="search":
          // очистку даёт наша кнопка, иначе крестиков два.
          "appearance-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden",
          "[&::-webkit-inner-spin-button]:hidden [&::-webkit-outer-spin-button]:hidden",
        )}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        {...rest}
        aria-describedby={describedBy}
        aria-invalid={isInvalid(invalid, rest["aria-invalid"]) || undefined}
      />
      </span>
      {suffix != null ? (
        <span id={`${affixId}-suffix`} aria-hidden="true" className="shrink-0 whitespace-nowrap text-text-muted">
          {suffix}
        </span>
      ) : null}
      {showClear ? (
        <IconButton label={t("clear")} icon={<X />} size="s" className="-mr-150" onClick={clear} />
      ) : null}
    </div>
  );
});
