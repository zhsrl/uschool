"use client";

import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group";
import { cva } from "class-variance-authority";
import { type ComponentProps, type ComponentRef, createContext, forwardRef, type ReactNode, useContext } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui chip-group

// Спека: ./chip-group.component.md. Чипсы-фильтры: пилюли sunken, выбранный — primary и раздувается
// (шире отступы, пружина ease-400). Один выбор со снятием или несколько. Radix ToggleGroup:
// стрелки между чипами, Tab — в группу и из неё. Тот же вид у RadioGroup appearance="chips".

export type ChipSize = "s" | "m";

/**
 * Вид чипа — общий с RadioGroup appearance="chips". selected: как помечен выбранный —
 * data-state="on" (ChipGroup) или aria-checked (RadioGroup).
 */
export const chipVariants = cva(
  [
    "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-050 rounded-full bg-sunken text-label-m whitespace-nowrap text-text",
    "transition-all duration-300 ease-400 disabled:cursor-not-allowed disabled:opacity-40",
    "not-disabled:hover:bg-linear-to-r not-disabled:hover:from-text/8 not-disabled:hover:to-text/8",
  ],
  {
    variants: {
      // S 32 только на десктопе, на мобилке становится M 40 — как у кнопок и полей.
      size: {
        s: "h-500 px-200 bp-200:h-400 bp-200:px-150",
        m: "h-500 px-200",
      },
      selected: {
        state: "",
        aria: "",
      },
    },
    compoundVariants: [
      { selected: "state", size: "s", className: "data-[state=on]:bg-primary data-[state=on]:px-300 data-[state=on]:text-on-primary data-[state=on]:hover:bg-primary-hover bp-200:data-[state=on]:px-250" },
      { selected: "state", size: "m", className: "data-[state=on]:bg-primary data-[state=on]:px-300 data-[state=on]:text-on-primary data-[state=on]:hover:bg-primary-hover" },
      { selected: "aria", size: "s", className: "aria-checked:bg-primary aria-checked:px-300 aria-checked:text-on-primary aria-checked:hover:bg-primary-hover bp-200:aria-checked:px-250" },
      { selected: "aria", size: "m", className: "aria-checked:bg-primary aria-checked:px-300 aria-checked:text-on-primary aria-checked:hover:bg-primary-hover" },
    ],
    defaultVariants: { size: "m", selected: "state" },
  },
);

const SizeContext = createContext<ChipSize>("m");

type CommonProps = {
  /** Имя группы для скринридера: «Продукт», «Статус». Видимую подпись ставь рядом сам. */
  label: string;
  /** m — 40px; s — 32px на десктопе (тулбары и фильтры над таблицей), на мобилке становится m. */
  size?: ChipSize;
  className?: string;
  children: ReactNode;
  disabled?: boolean;
};

type SingleProps = CommonProps & {
  /** single — выбран один или ни одного: повторный клик снимает выбор. */
  type: "single";
  /** "" — ничего не выбрано. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
};

type MultipleProps = CommonProps & {
  /** multiple — выбрано сколько угодно, в том числе ни одного. */
  type: "multiple";
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
};

export type ChipGroupProps = SingleProps | MultipleProps;

/** Ряд чипсов-фильтров. Не влезает — переносится на следующую строку. */
export const ChipGroup = forwardRef<ComponentRef<typeof ToggleGroupPrimitive.Root>, ChipGroupProps>(function ChipGroup(
  props: ChipGroupProps,
  ref,
) {
  const { label, size = "m", className, children, ...rest } = props;
  return (
    <ToggleGroupPrimitive.Root
      ref={ref}
      aria-label={label}
      className={cn("flex flex-row flex-wrap gap-100", className)}
      {...(rest as ComponentProps<typeof ToggleGroupPrimitive.Root>)}
    >
      <SizeContext.Provider value={size}>{children}</SizeContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
});

export type ChipProps = Omit<ComponentProps<typeof ToggleGroupPrimitive.Item>, "asChild" | "children"> & {
  /** Значение, которое уходит в onValueChange. */
  value: string;
  /** Подпись: одно-два слова. */
  children: ReactNode;
  /** Иконка или счётчик перед подписью. */
  icon?: ReactNode;
};

export const Chip = forwardRef<ComponentRef<typeof ToggleGroupPrimitive.Item>, ChipProps>(function Chip(
  { className, children, icon, ...props }: ChipProps,
  ref,
) {
  const size = useContext(SizeContext);
  return (
    <ToggleGroupPrimitive.Item ref={ref} className={cn(chipVariants({ size, selected: "state" }), className)} {...props}>
      {icon ? (
        <span aria-hidden="true" className="inline-flex size-200 shrink-0 *:size-full">
          {icon}
        </span>
      ) : null}
      {children}
    </ToggleGroupPrimitive.Item>
  );
});
