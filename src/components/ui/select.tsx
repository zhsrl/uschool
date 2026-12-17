"use client";

import { useTranslations } from "next-intl";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactNode } from "react";

import { useSlidingIndicator } from "@/lib/use-sliding-indicator";
import { cn } from "@/lib/utils";
import { fieldSurface, isInvalid } from "@/components/ui/input";

// @iminovart/ui select

// Спека: ./select.component.md. Триггер — как Input того же размера; список — оверлей с тенью.

type RootProps = Omit<ComponentProps<typeof SelectPrimitive.Root>, "children" | "dir">;

export type SelectProps = RootProps & {
  /** Как у Input: m — формы, s — тулбар таблицы на desktop; на мобилке s отрисовывается как m. */
  size?: "s" | "m";
  /** Текст, пока ничего не выбрано. */
  placeholder?: string;
  /** Состояние ошибки; внутри FormField ставится само из error. */
  invalid?: boolean;
  /** Пункты: SelectItem, SelectGroup + SelectLabel, SelectSeparator. */
  children: ReactNode;
  className?: string;
  /** Пропсы ниже уходят на триггер (FormField передаёт их сам). */
  id?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
};

const chevronSize = { s: "size-250 bp-200:size-200", m: "size-250" } as const;

export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(props: SelectProps, ref) {
  const t = useTranslations("Ui");
  const {
    size = "m",
    placeholder: placeholderText,
    invalid = false,
    children,
    className,
    id,
    "aria-label": ariaLabel,
    "aria-describedby": ariaDescribedBy,
    "aria-invalid": ariaInvalid,
    ...root
  } = props;
  const placeholder = placeholderText ?? t("select");

  return (
    <SelectPrimitive.Root {...root}>
      <SelectPrimitive.Trigger
        ref={ref}
        id={id}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={isInvalid(invalid, ariaInvalid) || undefined}
        className={cn(
          fieldSurface({ size }),
          "group cursor-pointer justify-between text-left",
          "aria-expanded:bg-island aria-expanded:outline-2 aria-expanded:outline-offset-2 aria-expanded:outline-accent-text aria-invalid:inset-ring aria-invalid:inset-ring-error",
          "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-canvas",
          "data-placeholder:text-text-subtle",
          className,
        )}
      >
        <span className="min-w-0 truncate">
          <SelectPrimitive.Value placeholder={placeholder} />
        </span>
        <SelectPrimitive.Icon
          aria-hidden="true"
          className={cn(
            "inline-flex shrink-0 text-text-muted transition-transform duration-200 ease-100 group-aria-expanded:rotate-180 *:size-full",
            chevronSize[size],
          )}
        >
          <ChevronDown />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className={cn(
            "z-50 min-w-[var(--radix-select-trigger-width)] max-h-[var(--radix-select-content-available-height)]",
            "overflow-hidden rounded-300 bg-island p-050 text-text shadow-100",
            // Появление: fade + лёгкий масштаб от края триггера (раздел Motion в DESIGN.md).
            "origin-[var(--radix-select-content-transform-origin)] animate-pop-in",
          )}
        >
          <HighlightViewport>{children}</HighlightViewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
});

/** Подсветка пункта не мигает, а скользит за курсором и стрелками (#15). */
function HighlightViewport({ children }: { children: ReactNode }) {
  const indicator = useSlidingIndicator<HTMLDivElement>('[role="option"][data-highlighted]');
  return (
    <SelectPrimitive.Viewport
      ref={indicator.ref}
      data-indicator={indicator.visible || undefined}
      style={{
        "--indicator-x": indicator.box.x,
        "--indicator-y": indicator.box.y,
        "--indicator-w": indicator.box.w,
        "--indicator-h": indicator.box.h,
      }}
      className="group/select"
    >
      {indicator.visible ? <span aria-hidden="true" className="indicator rounded-200 bg-text/8" /> : null}
      {children}
    </SelectPrimitive.Viewport>
  );
}

export type SelectItemProps = Omit<ComponentProps<typeof SelectPrimitive.Item>, "asChild">;

/** Пункт списка. Выбранный — галочка справа, фон не меняется. */
export const SelectItem = forwardRef<ComponentRef<typeof SelectPrimitive.Item>, SelectItemProps>(function SelectItem({ className, children, ...props }: SelectItemProps, ref) {
  return (
    <SelectPrimitive.Item
      className={cn(
        "relative flex h-500 cursor-pointer items-center justify-between gap-200 rounded-200 px-150 text-body-m text-text outline-none select-none",
        "data-highlighted:bg-text/8 group-data-indicator/select:data-highlighted:bg-transparent data-disabled:cursor-not-allowed data-disabled:opacity-40",
        className,
      )}
      ref={ref}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator aria-hidden="true" className="inline-flex size-200 *:size-full">
        <Check />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
});

export const SelectGroup = SelectPrimitive.Group;

/** Подпись группы пунктов. */
export const SelectLabel = forwardRef<ComponentRef<typeof SelectPrimitive.Label>, ComponentProps<typeof SelectPrimitive.Label>>(function SelectLabel({ className, ...props }: ComponentProps<typeof SelectPrimitive.Label>, ref) {
  return <SelectPrimitive.Label className={cn("px-150 pt-100 text-label-s text-text-muted", className)} ref={ref} {...props} />;
});

/** Разделитель групп: 1px divider. */
export const SelectSeparator = forwardRef<ComponentRef<typeof SelectPrimitive.Separator>, ComponentProps<typeof SelectPrimitive.Separator>>(function SelectSeparator({ className, ...props }: ComponentProps<typeof SelectPrimitive.Separator>, ref) {
  return <SelectPrimitive.Separator className={cn("my-050 h-px bg-divider", className)} ref={ref} {...props} />;
});
