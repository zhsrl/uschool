"use client";

import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight, Dot } from "lucide-react";
import { type ComponentProps, type ComponentRef, forwardRef } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui dropdown-menu

// Спека: ./dropdown-menu.component.md. Список действий в оверлее-острове; вид — как у списка Select.

export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;
export const DropdownMenuGroup = MenuPrimitive.Group;
export const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup;
export const DropdownMenuSub = MenuPrimitive.Sub;

const surface = [
  "z-50 min-w-[var(--radix-dropdown-menu-trigger-width)] max-w-overlay-200 overflow-y-auto",
  "max-h-[var(--radix-dropdown-menu-content-available-height)]",
  "rounded-300 bg-island p-050 text-text shadow-100",
  "origin-[var(--radix-dropdown-menu-content-transform-origin)] animate-pop-in data-[state=closed]:animate-pop-out",
];

export type DropdownMenuContentProps = ComponentProps<typeof MenuPrimitive.Content>;

/** Меню. По умолчанию под триггером, левым краем по нему (`align="start"`); у ⋯ в строке — `align="end"`. */
export const DropdownMenuContent = forwardRef<ComponentRef<typeof MenuPrimitive.Content>, DropdownMenuContentProps>(function DropdownMenuContent({ className, sideOffset = 4, align = "start", ...props }: DropdownMenuContentProps, ref) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content sideOffset={sideOffset} align={align} collisionPadding={8} className={cn(surface, className)} ref={ref} {...props} />
    </MenuPrimitive.Portal>
  );
});

// Пункт: высота h-500, слой состояния 8% при подсветке; иконка 20px слева тем же цветом, что текст.
const itemBase = [
  "relative flex h-500 cursor-pointer items-center gap-150 rounded-200 px-150 text-label-m whitespace-nowrap outline-none select-none",
  "data-highlighted:bg-text/8 data-disabled:cursor-not-allowed data-disabled:opacity-40",
  "[&_svg]:size-250 [&_svg]:shrink-0",
  // Иконка пункта оживает при подсветке (#15): сдвиг на 4px и лёгкий наклон.
  "[&>svg:first-child]:transition-transform [&>svg:first-child]:duration-200 [&>svg:first-child]:ease-100",
  "data-highlighted:[&>svg:first-child]:translate-x-050 data-highlighted:[&>svg:first-child]:-rotate-8",
];

export type DropdownMenuItemProps = ComponentProps<typeof MenuPrimitive.Item> & {
  /** danger — необратимое действие («Удалить»): текст и иконка error. Всегда последним, после разделителя. */
  variant?: "default" | "danger";
};

export const DropdownMenuItem = forwardRef<ComponentRef<typeof MenuPrimitive.Item>, DropdownMenuItemProps>(function DropdownMenuItem({ variant = "default", className, ...props }: DropdownMenuItemProps, ref) {
  return (
    <MenuPrimitive.Item
      className={cn(itemBase, variant === "danger" ? "text-error" : "text-text", className)}
      ref={ref}
      {...props}
    />
  );
});

/** Пункт-флажок: галочка справа, меню не закрывается (onSelect с preventDefault — по желанию). */
export const DropdownMenuCheckboxItem = forwardRef<ComponentRef<typeof MenuPrimitive.CheckboxItem>, ComponentProps<typeof MenuPrimitive.CheckboxItem>>(function DropdownMenuCheckboxItem({ className, children, ...props }: ComponentProps<typeof MenuPrimitive.CheckboxItem>, ref) {
  return (
    <MenuPrimitive.CheckboxItem className={cn(itemBase, "justify-between text-text", className)} ref={ref} {...props}>
      <span className="flex min-w-0 items-center gap-150">{children}</span>
      <MenuPrimitive.ItemIndicator aria-hidden="true" className="inline-flex [&_svg]:size-200">
        <Check />
      </MenuPrimitive.ItemIndicator>
    </MenuPrimitive.CheckboxItem>
  );
});

/** Пункт выбора одного из нескольких (сортировка, вид): точка справа. */
export const DropdownMenuRadioItem = forwardRef<ComponentRef<typeof MenuPrimitive.RadioItem>, ComponentProps<typeof MenuPrimitive.RadioItem>>(function DropdownMenuRadioItem({ className, children, ...props }: ComponentProps<typeof MenuPrimitive.RadioItem>, ref) {
  return (
    <MenuPrimitive.RadioItem className={cn(itemBase, "justify-between text-text", className)} ref={ref} {...props}>
      <span className="flex min-w-0 items-center gap-150">{children}</span>
      <MenuPrimitive.ItemIndicator aria-hidden="true" className="inline-flex">
        <Dot />
      </MenuPrimitive.ItemIndicator>
    </MenuPrimitive.RadioItem>
  );
});

/** Подпись группы пунктов — как у Select. */
export const DropdownMenuLabel = forwardRef<ComponentRef<typeof MenuPrimitive.Label>, ComponentProps<typeof MenuPrimitive.Label>>(function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof MenuPrimitive.Label>, ref) {
  return <MenuPrimitive.Label className={cn("px-150 pt-100 pb-050 text-label-s text-text-muted", className)} ref={ref} {...props} />;
});

export const DropdownMenuSeparator = forwardRef<ComponentRef<typeof MenuPrimitive.Separator>, ComponentProps<typeof MenuPrimitive.Separator>>(function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof MenuPrimitive.Separator>, ref) {
  return <MenuPrimitive.Separator className={cn("my-050 h-px bg-divider", className)} ref={ref} {...props} />;
});

/** Сочетание клавиш справа от текста пункта: «⌘K». Только подсказка — само сочетание вешает приложение. */
export const DropdownMenuShortcut = forwardRef<HTMLSpanElement, ComponentProps<"span">>(function DropdownMenuShortcut({ className, ...props }: ComponentProps<"span">, ref) {
  return <span aria-hidden="true" className={cn("ml-auto pl-200 font-mono text-code-s text-text-subtle", className)} ref={ref} {...props} />;
});

/** Пункт, открывающий вложенное меню: шеврон справа (переход). Глубже одного уровня не вкладывать. */
export const DropdownMenuSubTrigger = forwardRef<ComponentRef<typeof MenuPrimitive.SubTrigger>, ComponentProps<typeof MenuPrimitive.SubTrigger>>(function DropdownMenuSubTrigger({ className, children, ...props }: ComponentProps<typeof MenuPrimitive.SubTrigger>, ref) {
  return (
    <MenuPrimitive.SubTrigger className={cn(itemBase, "text-text data-[state=open]:bg-text/8", className)} ref={ref} {...props}>
      {children}
      <ChevronRight aria-hidden="true" className="ml-auto text-text-muted" />
    </MenuPrimitive.SubTrigger>
  );
});

export const DropdownMenuSubContent = forwardRef<ComponentRef<typeof MenuPrimitive.SubContent>, ComponentProps<typeof MenuPrimitive.SubContent>>(function DropdownMenuSubContent({ className, ...props }: ComponentProps<typeof MenuPrimitive.SubContent>, ref) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.SubContent
        sideOffset={8}
        collisionPadding={8}
        // Подменю въезжает сбоку, со стороны родительского меню (#15).
        className={cn(
          surface,
          "data-[side=right]:animate-enter-from-left data-[side=left]:animate-enter-from-right",
          className,
        )}
        ref={ref}
        {...props}
      />
    </MenuPrimitive.Portal>
  );
});
