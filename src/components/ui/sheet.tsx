"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cva } from "class-variance-authority";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactNode } from "react";

import { AutoHeight } from "@/lib/auto-height";
import { cn } from "@/lib/utils";
import { OverlayCloseButton, scrimClasses } from "@/components/ui/dialog";

// @iminovart/ui sheet

// Спека: ./sheet.component.md. Панель-остров, выезжающая от края экрана; Radix Dialog внутри.

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

// Обёртка на весь экран держит остров с отступом gap-150 от краёв и уезжает целиком.
const frameVariants = cva("pointer-events-none fixed inset-0 z-50 flex p-150 outline-none", {
  variants: {
    side: {
      right: "justify-end animate-slide-in-right data-[state=closed]:animate-slide-out-right",
      left: "justify-start animate-slide-in-left data-[state=closed]:animate-slide-out-left",
      // Снизу сверху остаётся полоса подложки pt-800: за ней видно экран, понятно, куда закрывать.
      bottom: "flex-col justify-end pt-800 animate-slide-in-bottom data-[state=closed]:animate-slide-out-bottom",
    },
  },
});

const panelVariants = cva(
  "pointer-events-auto relative overflow-y-auto rounded-400 bg-island p-200 text-text shadow-100 bp-200:p-300",
  {
    variants: {
      side: {
        right: "h-full w-full max-w-overlay-300",
        left: "h-full w-full max-w-overlay-300",
        bottom: "max-h-full w-full",
      },
    },
  },
);

export type SheetContentProps = Omit<ComponentProps<typeof DialogPrimitive.Content>, "asChild"> & {
  /** right — фильтры, детали записи; left — навигация (Sidebar на мобилке); bottom — действия на мобилке. */
  side?: "right" | "left" | "bottom";
  /** Крестик в правом верхнем углу. */
  showClose?: boolean;
  /** Блоки внутри появляются каскадом вслед за шторкой (#15). Для фильтров и меню; не для длинных форм. */
  stagger?: boolean;
  children: ReactNode;
};

export const SheetContent = forwardRef<ComponentRef<typeof DialogPrimitive.Content>, SheetContentProps>(function SheetContent({ side = "right", showClose = true, stagger = false, className, children, ...props }: SheetContentProps, ref) {
  const layout = cn("flex flex-col gap-300", side !== "bottom" && "min-h-full", stagger && "stagger-children");
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={scrimClasses} />
      <DialogPrimitive.Content className={frameVariants({ side })} ref={ref} {...props}>
        {side === "bottom" ? (
          // Снизу высота по содержимому — меняется плавно (#15).
          <AutoHeight className={cn(panelVariants({ side }), className)} innerClassName={layout}>
            {children}
            {showClose && <OverlayCloseButton />}
          </AutoHeight>
        ) : (
          <div className={cn(panelVariants({ side }), className)}>
            <div style={{ "--stagger-base": "150ms" }} className={layout}>
              {children}
            </div>
            {showClose && <OverlayCloseButton />}
          </div>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
});

export const SheetHeader = forwardRef<HTMLDivElement, ComponentProps<"div">>(function SheetHeader({ className, ...props }: ComponentProps<"div">, ref) {
  return <div className={cn("flex flex-col gap-100 pr-500", className)} ref={ref} {...props} />;
});

/** Прилипает к низу панели; кнопки на всю ширину, главная — сверху (последняя в разметке). */
export const SheetFooter = forwardRef<HTMLDivElement, ComponentProps<"div">>(function SheetFooter({ className, ...props }: ComponentProps<"div">, ref) {
  return <div className={cn("mt-auto flex flex-col-reverse gap-100 *:w-full", className)} ref={ref} {...props} />;
});

export const SheetTitle = forwardRef<ComponentRef<typeof DialogPrimitive.Title>, ComponentProps<typeof DialogPrimitive.Title>>(function SheetTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>, ref) {
  return <DialogPrimitive.Title className={cn("text-title-l text-text", className)} ref={ref} {...props} />;
});

export const SheetDescription = forwardRef<ComponentRef<typeof DialogPrimitive.Description>, ComponentProps<typeof DialogPrimitive.Description>>(function SheetDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>, ref) {
  return <DialogPrimitive.Description className={cn("text-body-m text-text-muted", className)} ref={ref} {...props} />;
});
