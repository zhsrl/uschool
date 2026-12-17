"use client";

import { forwardRef, type TextareaHTMLAttributes, useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui textarea

// Спека: ./textarea.component.md. Многострочное поле в том же виде, что Input:
// углубление canvas без обводки, фокус и ошибка те же. Растёт по высоте под текст до maxRows.

export type TextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "rows"> & {
  /** Высота пустого поля в строках. */
  rows?: number;
  /** Дальше поле не растёт, текст прокручивается. 0 — без предела. */
  maxRows?: number;
  /** Состояние ошибки. Внутри FormField ставится само из error. */
  invalid?: boolean;
};

/** Ошибка: проп invalid или aria-invalid от FormField ("false" и false — не ошибка). Как у Input. */
function isInvalid(invalid: boolean, ariaInvalid: unknown): boolean {
  return invalid || (ariaInvalid !== undefined && ariaInvalid !== false && ariaInvalid !== "false");
}

/** Высота под текст: от rows до maxRows строк, дальше — прокрутка внутри поля. */
function fitHeight(el: HTMLTextAreaElement, maxRows: number) {
  el.style.height = "auto";
  const cs = getComputedStyle(el);
  const line = Number.parseFloat(cs.lineHeight);
  const padding = Number.parseFloat(cs.paddingTop) + Number.parseFloat(cs.paddingBottom);
  const max = maxRows > 0 && line > 0 ? line * maxRows + padding : Number.POSITIVE_INFINITY;
  el.style.height = `${Math.min(el.scrollHeight, max)}px`;
  el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(props: TextareaProps, ref) {
  const { rows = 3, maxRows = 10, invalid = false, className, onInput, ...rest } = props;
  const inner = useRef<HTMLTextAreaElement | null>(null);

  const setRef = (node: HTMLTextAreaElement | null) => {
    inner.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };

  // Управляемое значение могли поменять снаружи (очистили после отправки) — высота догоняет.
  useLayoutEffect(() => {
    if (inner.current) fitHeight(inner.current, maxRows);
  }, [rest.value, rows, maxRows]);

  return (
    <textarea
      ref={setRef}
      rows={rows}
      className={cn(
        "block w-full min-w-0 resize-none rounded-200 bg-canvas px-200 py-100 text-body-l text-text bp-200:text-body-m",
        "transition duration-200 ease-100 placeholder:text-text-subtle hover:bg-sunken",
        "focus:bg-island focus:outline-2 focus:outline-offset-2 focus:outline-accent-text",
        // Мягкое кольцо фокуса (#15) — как у Input.
        "ring-0 ring-accent-subtle focus:ring-6",
        // Ошибка — внутренняя обводка error, фон обычный.
        "aria-invalid:inset-ring aria-invalid:inset-ring-error",
        "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-canvas read-only:hover:bg-canvas",
        className,
      )}
      onInput={(event) => {
        fitHeight(event.currentTarget, maxRows);
        onInput?.(event);
      }}
      {...rest}
      aria-invalid={isInvalid(invalid, rest["aria-invalid"]) || undefined}
    />
  );
});
