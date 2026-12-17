"use client";

import { useTranslations } from "next-intl";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { CircleAlert } from "lucide-react";
import { type ComponentProps, type ComponentRef, createContext, forwardRef, type ReactNode, useContext, useId } from "react";

import { mergeRefs } from "@/lib/merge-refs";
import { useSlidingIndicator } from "@/lib/use-sliding-indicator";
import { cn } from "@/lib/utils";
import { chipVariants } from "@/components/ui/chip-group";

// @iminovart/ui radio-group

type Appearance = "default" | "segmented" | "chips";
const AppearanceContext = createContext<Appearance>("default");
type Size = "s" | "m";
const SizeContext = createContext<Size>("m");

// Сегменты по высоте как поле и кнопка того же размера: M 40 (сегмент 32 + p-050), S 32 только на десктопе.
// У S радиусы на шаг меньше, как у кнопки S: плашка 8, сегмент 4.
const segmentGroupSize = { s: "bp-200:rounded-100", m: "" } as const;
const segmentSize = { s: "h-400 bp-200:h-300 bp-200:rounded-050 bp-200:px-100", m: "h-400" } as const;
const plateSize = { s: "bp-200:rounded-050", m: "" } as const;

// Спека: ./radio-group.component.md. Один вариант из 2–5 видимых сразу. Выбранный — primary, как у Checkbox.
// Группу нельзя подписать через <label for>, поэтому заголовок, подсказка и ошибка — свои, а не FormField.

/** У группы есть имя: видимый заголовок label или aria-label. */
type GroupLabelProps =
  | { label: string; "aria-label"?: never }
  | { label?: never; "aria-label": string };

type RootProps = Omit<
  ComponentProps<typeof RadioGroupPrimitive.Root>,
  "asChild" | "aria-label" | "aria-labelledby" | "aria-describedby" | "aria-invalid" | "dir" | "loop"
>;

export type RadioGroupProps = RootProps &
  GroupLabelProps & {
    /** Подсказка под группой. Скрывается, пока есть ошибка. */
    hint?: ReactNode;
    /** Текст ошибки: ничего не выбрано при отправке. Пока он есть, группа в состоянии error. */
    error?: string;
    /** Выбор можно не делать: к заголовку добавляется «необязательно». */
    optional?: boolean;
    /** vertical — по умолчанию; horizontal — 2–3 коротких варианта в строку. */
    orientation?: "vertical" | "horizontal";
    /**
     * default — кружки с подписями; segmented — 2–4 коротких варианта в одной плашке, фон переезжает
     * к выбранному; chips — фильтры-чипы, выбранный плавно раздувается. У segmented и chips нет description.
     */
    appearance?: Appearance;
    /** Только для segmented: m — 40px, как поле и кнопка M; s — 32px на десктопе, на мобилке становится M. */
    size?: Size;
  };

export const RadioGroup = forwardRef<ComponentRef<typeof RadioGroupPrimitive.Root>, RadioGroupProps>(function RadioGroup(props: RadioGroupProps, ref) {
  const t = useTranslations("Ui");
  const {
    label,
    hint,
    error,
    optional = false,
    orientation = "vertical",
    appearance = "default",
    size = "m",
    disabled,
    className,
    children,
    id: idProp,
    ...rest
  } = props;
  // Сегменты: плашка выбранного варианта переезжает к новому (#15).
  const indicator = useSlidingIndicator<HTMLDivElement>('[role="radio"][aria-checked="true"]');
  const segmented = appearance === "segmented";
  const autoId = useId();
  const id = idProp ?? autoId;
  const labelId = label ? `${id}-label` : undefined;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className={cn("flex w-full flex-col gap-100", className)}>
      {label ? (
        <div id={labelId} className={cn("text-label-m text-text", disabled && "opacity-40")}>
          {label}
          {optional ? <>{" "}<span className="text-text-muted">{t("optional")}</span></> : null}
        </div>
      ) : null}
      <RadioGroupPrimitive.Root
        id={id}
        orientation={orientation}
        disabled={disabled}
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        ref={segmented ? mergeRefs(indicator.ref, ref) : ref}
        data-indicator={(segmented && indicator.visible) || undefined}
        style={{
          "--indicator-x": indicator.box.x,
          "--indicator-y": indicator.box.y,
          "--indicator-w": indicator.box.w,
          "--indicator-h": indicator.box.h,
        }}
        className={cn(
          "group/radio-group flex",
          appearance === "segmented"
            ? cn("relative inline-flex max-w-full gap-050 self-start rounded-200 bg-canvas p-050", segmentGroupSize[size])
            : appearance === "chips"
              ? "flex-row flex-wrap gap-100"
              : orientation === "vertical"
                ? "flex-col bp-200:gap-100"
                : "flex-row flex-wrap gap-x-300 bp-200:gap-y-100",
        )}
        {...rest}
      >
        {segmented && indicator.visible ? (
          <span aria-hidden="true" className={cn("indicator rounded-100 bg-island", plateSize[size])} />
        ) : null}
        <AppearanceContext.Provider value={appearance}>
          <SizeContext.Provider value={size}>{children}</SizeContext.Provider>
        </AppearanceContext.Provider>
      </RadioGroupPrimitive.Root>
      <div aria-live="polite">
        {error ? (
          <p id={errorId} className="flex items-start gap-050 text-caption text-error">
            <CircleAlert aria-hidden="true" className="size-200 shrink-0" />
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className={cn("text-caption text-text-muted", disabled && "opacity-40")}>
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
});

type ItemProps = Omit<ComponentProps<typeof RadioGroupPrimitive.Item>, "asChild" | "children">;

export type RadioProps = ItemProps & {
  /** Подпись справа, обязательна: радио без подписи не понять. */
  label: ReactNode;
  /** Вторая строка под подписью: цена, срок, условие. */
  description?: ReactNode;
};

export const Radio = forwardRef<ComponentRef<typeof RadioGroupPrimitive.Item>, RadioProps>(function Radio({ label, description, className, id: idProp, ...rest }: RadioProps, ref) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const descriptionId = description ? `${id}-description` : undefined;
  const appearance = useContext(AppearanceContext);
  const size = useContext(SizeContext);

  if (appearance !== "default") {
    // Сегмент или чип: вся кнопка — вариант, подпись внутри.
    return (
      <RadioGroupPrimitive.Item
        id={id}
        className={cn(
          "relative inline-flex shrink-0 cursor-pointer items-center justify-center text-label-m whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40",
          appearance === "segmented"
            ? cn(
                "rounded-100 px-150 text-text-muted transition-colors duration-200 ease-100 hover:text-text",
                "aria-checked:bg-island aria-checked:text-text group-data-indicator/radio-group:aria-checked:bg-transparent",
                segmentSize[size],
              )
            : // Чип — тот же вид, что у ChipGroup (размер S): выбранный раздувается с пружиной ease-400.
              chipVariants({ size: "s", selected: "aria" }),
          className,
        )}
        ref={ref}
        {...rest}
      >
        {label}
      </RadioGroupPrimitive.Item>
    );
  }

  return (
    // Вся строка — зона нажатия; на мобилке не ниже 44px.
    <div className={cn("group/radio flex min-h-550 items-center bp-200:min-h-0", "has-disabled:opacity-40", className)}>
      <div className="flex items-start gap-150">
        {/* Невидимый символ задаёт высоту строки текста: круг встаёт по центру первой строки подписи. */}
        <span className="flex items-center text-body-m">
          {"​"}
          <RadioGroupPrimitive.Item
            id={id}
            aria-describedby={descriptionId}
            className={cn(
              "inline-flex size-250 shrink-0 cursor-pointer items-center justify-center rounded-full bg-sunken",
              "transition duration-100 ease-100 disabled:cursor-not-allowed",
              "not-aria-checked:not-disabled:group-hover/radio:bg-linear-to-r not-aria-checked:not-disabled:group-hover/radio:from-text/8 not-aria-checked:not-disabled:group-hover/radio:to-text/8",
              "aria-checked:bg-primary aria-checked:not-disabled:group-hover/radio:bg-primary-hover",
              // Граница невыбранного круга: заливка sunken на острове почти не видна (особенно в тёмной теме).
              "not-aria-checked:inset-ring not-aria-checked:inset-ring-text-subtle",
              "not-aria-checked:group-aria-invalid/radio-group:inset-ring-error",
            )}
            ref={ref}
            {...rest}
          >
            {/* Точка вырастает из центра (#15). */}
            <RadioGroupPrimitive.Indicator className="size-100 animate-scale-in rounded-full bg-on-primary" />
          </RadioGroupPrimitive.Item>
        </span>
        <div className="flex min-w-0 flex-col">
          <label htmlFor={id} className="cursor-pointer text-body-m text-text group-has-disabled/radio:cursor-not-allowed">
            {label}
          </label>
          {description ? (
            <p id={descriptionId} className="text-body-s text-text-muted">
              {description}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
});
