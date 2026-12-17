"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import { type ComponentProps, type ComponentRef, createContext, forwardRef, type ReactNode, useContext } from "react";

import { mergeRefs } from "@/lib/merge-refs";
import { useSlidingIndicator } from "@/lib/use-sliding-indicator";
import { cn } from "@/lib/utils";

// @iminovart/ui tabs

// Спека: ./tabs.component.md. Переключатель видов внутри острова: углубление canvas,
// активная вкладка — плашка island. Radix Tabs: стрелки, Home / End, роли tablist / tab / tabpanel.

export const Tabs = TabsPrimitive.Root;

type Size = "s" | "m";
const SizeContext = createContext<Size>("m");

// Высота ряда как у поля и кнопки того же размера: M 40 (вкладка 32 + p-050), S 32 только на десктопе.
// У S радиусы на шаг меньше, как у кнопки S: ряд 8, вкладка и плашка 4.
const listSize = { s: "bp-200:rounded-100", m: "" } as const;
const triggerSize = { s: "h-400 bp-200:h-300 bp-200:rounded-050 bp-200:px-100", m: "h-400" } as const;
const plateSize = { s: "bp-200:rounded-050", m: "" } as const;

export type TabsListProps = ComponentProps<typeof TabsPrimitive.List> & {
  /** full — вкладки делят ширину поровну (мобилка, Sheet); auto — по содержимому. */
  width?: "auto" | "full";
  /** m — 40px, как поле и кнопка M; s — 32px на десктопе (тулбары, таблицы), на мобилке становится M. */
  size?: Size;
};

/** Ряд вкладок. Не влезает — прокручивается по горизонтали, а не переносится. */
export const TabsList = forwardRef<ComponentRef<typeof TabsPrimitive.List>, TabsListProps>(function TabsList({ width = "auto", size = "m", className, children, ...props }: TabsListProps, ref) {
  // Плашка активной вкладки переезжает к новой (#15). Пока не измерена — фон рисует сама вкладка.
  const indicator = useSlidingIndicator<HTMLDivElement>('[role="tab"][data-state="active"]');
  return (
    <TabsPrimitive.List
      ref={mergeRefs(indicator.ref, ref)}
      data-indicator={indicator.visible || undefined}
      style={{
        "--indicator-x": indicator.box.x,
        "--indicator-y": indicator.box.y,
        "--indicator-w": indicator.box.w,
        "--indicator-h": indicator.box.h,
      }}
      className={cn(
        "group/tabs relative max-w-full gap-050 overflow-x-auto rounded-200 bg-canvas p-050",
        // full: вкладки делят ширину и уже по отступам (px-100), чтобы на 375px влезали три коротких.
        width === "full" ? "flex w-full *:flex-1 *:px-100" : "inline-flex",
        listSize[size],
        className,
      )}
      {...props}
    >
      {indicator.visible ? (
        <span aria-hidden="true" className={cn("indicator rounded-100 bg-island", plateSize[size])} />
      ) : null}
      <SizeContext.Provider value={size}>{children}</SizeContext.Provider>
    </TabsPrimitive.List>
  );
});

export type TabsTriggerProps = Omit<ComponentProps<typeof TabsPrimitive.Trigger>, "children" | "asChild"> & {
  children: ReactNode;
  /** Счётчик справа: Counter или число. */
  count?: ReactNode;
};

export const TabsTrigger = forwardRef<ComponentRef<typeof TabsPrimitive.Trigger>, TabsTriggerProps>(function TabsTrigger({ className, children, count, ...props }: TabsTriggerProps, ref) {
  const size = useContext(SizeContext);
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-100 rounded-100 px-150 text-label-m whitespace-nowrap text-text-muted",
        "transition-colors duration-200 ease-100 hover:text-text",
        "data-[state=active]:bg-island data-[state=active]:text-text group-data-indicator/tabs:data-[state=active]:bg-transparent",
        "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-text-muted",
        triggerSize[size],
        className,
      )}
      ref={ref}
      {...props}
    >
      {children}
      {/* Пробел для скринридера: «Новые 12», а не «Новые12». Во flex он не виден. */}
      {" "}
      {count !== undefined && count !== null && (
        <span className="text-label-s tabular-nums text-text-subtle">{count}</span>
      )}
    </TabsPrimitive.Trigger>
  );
});

export const TabsContent = forwardRef<ComponentRef<typeof TabsPrimitive.Content>, ComponentProps<typeof TabsPrimitive.Content>>(function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>, ref) {
  return <TabsPrimitive.Content className={cn("min-w-0 rounded-200 animate-enter", className)} ref={ref} {...props} />;
});
