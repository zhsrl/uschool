"use client";

import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Minus } from "lucide-react";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactNode, useId, useState } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui checkbox

// Спека: ./checkbox.component.md. Отмеченный — primary, а не accent: акцент в системе один и редкий.

type CheckedState = boolean | "indeterminate";

/** Подпись обязательна: видимая label или aria-label (выбор строк таблицы). Флажок без подписи не собирается. */
type LabelProps =
  | { label: ReactNode; "aria-label"?: never }
  | { label?: never; "aria-label": string };

type RootProps = Omit<
  ComponentProps<typeof CheckboxPrimitive.Root>,
  "children" | "asChild" | "checked" | "defaultChecked" | "aria-label"
>;

export type CheckboxProps = RootProps &
  LabelProps & {
    /** Вторая строка под подписью: пояснение, ссылка на условия. */
    description?: ReactNode;
    /** "indeterminate" — только у флажка «выбрать все», когда выбрана часть. */
    checked?: CheckedState;
    defaultChecked?: CheckedState;
    /** Обязательный флажок не отмечен при отправке («Согласен с условиями»). */
    invalid?: boolean;
    /** Список задач: отмеченная подпись плавно зачёркивается и бледнеет. */
    strikethrough?: boolean;
  };

export const Checkbox = forwardRef<ComponentRef<typeof CheckboxPrimitive.Root>, CheckboxProps>(function Checkbox(props: CheckboxProps, ref) {
  const {
    label,
    description,
    checked,
    defaultChecked = false,
    onCheckedChange,
    invalid = false,
    strikethrough = false,
    className,
    id: idProp,
    ...rest
  } = props;
  const autoId = useId();
  const id = idProp ?? autoId;
  const descriptionId = description ? `${id}-description` : undefined;
  // Своя копия состояния — чтобы выбрать иконку и фон без data-атрибутов в классах.
  const [own, setOwn] = useState<CheckedState>(defaultChecked);
  const state = checked ?? own;
  const on = state !== false;

  return (
    // Вся строка — зона нажатия; на мобилке не ниже 44px.
    <div className={cn("group flex min-h-550 items-center bp-200:min-h-0", "has-disabled:opacity-40", className)}>
      <div className="flex items-start gap-150">
        {/* Невидимый символ задаёт высоту строки текста: квадрат встаёт по центру первой строки подписи. */}
        <span className="flex items-center text-body-m">
          {"​"}
          <CheckboxPrimitive.Root
            id={id}
            checked={state}
            onCheckedChange={(next) => {
              setOwn(next);
              onCheckedChange?.(next);
            }}
            aria-invalid={invalid || undefined}
            aria-describedby={descriptionId}
            className={cn(
              "inline-flex size-250 shrink-0 cursor-pointer items-center justify-center rounded-050 transition duration-100 ease-100",
              "disabled:cursor-not-allowed",
              on
                ? "bg-primary text-on-primary not-disabled:group-hover:bg-primary-hover"
                : "bg-sunken inset-ring inset-ring-text-subtle not-disabled:group-hover:bg-linear-to-r not-disabled:group-hover:from-text/8 not-disabled:group-hover:to-text/8",
              invalid && !on && "inset-ring inset-ring-error",
            )}
            ref={ref}
            {...rest}
          >
            <CheckboxPrimitive.Indicator className="inline-flex size-200 *:size-full" aria-hidden="true">
              {state === "indeterminate" ? (
                <Minus />
              ) : (
                // Галочка прорисовывается линией за 200ms (#15), а не появляется целиком.
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" className="animate-draw-fast" />
                </svg>
              )}
            </CheckboxPrimitive.Indicator>
          </CheckboxPrimitive.Root>
        </span>
        {label !== undefined ? (
          <div className="flex min-w-0 flex-col">
            <label htmlFor={id} className="cursor-pointer text-body-m text-text group-has-disabled:cursor-not-allowed">
              {strikethrough ? (
                // Линия зачёркивания растёт слева направо после галочки.
                <span
                  className={cn(
                    "relative transition-colors duration-300 ease-100",
                    "after:absolute after:inset-x-0 after:top-1/2 after:h-px after:origin-left after:bg-current after:transition-transform after:duration-300 after:ease-100",
                    state === true ? "text-text-muted after:scale-x-100" : "after:scale-x-0",
                  )}
                >
                  {label}
                </span>
              ) : (
                label
              )}
            </label>
            {description ? (
              <p id={descriptionId} className="text-body-s text-text-muted">
                {description}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
});
