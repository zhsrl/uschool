"use client";

import { useTranslations } from "next-intl";
import { Slot } from "@radix-ui/react-slot";
import { CircleAlert } from "lucide-react";
import { useEffect, useId, useState, type ReactElement, type ReactNode } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui form-field

// Спека: ./form-field.component.md. Подпись сверху, подсказка или ошибка снизу; связи для скринридера — сам.

export type FormFieldProps = {
  /** Подпись поля, обязательна. Коротко, без двоеточия: «Email», «Номер карты». */
  label: string;
  /** Подсказка под полем: формат, ограничения. Скрывается, пока есть ошибка. */
  hint?: ReactNode;
  /** Текст ошибки. Пока он есть, поле в состоянии error. */
  error?: string;
  /** Поле можно не заполнять: к подписи добавляется «необязательно». Звёздочек нет. */
  optional?: boolean;
  /** Ровно одно поле: Input, Textarea или Select. Получает id, aria-describedby, aria-invalid. */
  children: ReactElement;
  className?: string;
};

export function FormField({ label, hint, error, optional = false, children, className }: FormFieldProps) {
  const t = useTranslations("Ui");
  const autoId = useId();
  const childId = (children.props as { id?: string }).id;
  const id = childId ?? autoId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  // aria-invalid передаём только при ошибке: иначе undefined перебил бы invalid, заданный у поля руками.
  // Уходящая подсказка живёт до конца своей анимации, потом убирается из DOM.
  const [hintLeft, setHintLeft] = useState(false);
  useEffect(() => {
    if (!error) setHintLeft(false);
  }, [error]);

  const fieldProps: Record<string, unknown> = { id, "aria-describedby": describedBy };
  if (error) {
    fieldProps["aria-invalid"] = true;
    // Ошибка (#15): поле коротко покачивается (animate-shake, 3px), без всплывающих окон.
    fieldProps.className = "animate-shake";
  }

  return (
    <div className={cn("group flex w-full flex-col gap-100", className)}>
      <label htmlFor={id} data-slot="label" className="text-label-m text-text group-has-disabled:opacity-40">
        {label}
        {optional ? <>{" "}<span className="text-text-muted">{t("optional")}</span></> : null}
      </label>
      <Slot {...fieldProps}>{children}</Slot>
      {/* Подсказка и ошибка занимают одно место; появление ошибки читается без переноса фокуса. */}
      {/* Ошибка при подсказке (#15): серая подсказка уходит вверх, ошибка приходит снизу на её место. */}
      <div aria-live="polite" className="grid overflow-hidden *:col-start-1 *:row-start-1">
        {error && hint && !hintLeft ? (
          <p aria-hidden="true" className="animate-roll-out-up text-caption text-text-muted" onAnimationEnd={() => setHintLeft(true)}>
            {hint}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} className={cn("flex items-start gap-050 text-caption text-error", hint && "animate-roll-in-up")}>
            <CircleAlert aria-hidden="true" className="size-200 shrink-0" />
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-caption text-text-muted group-has-disabled:opacity-40">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}
