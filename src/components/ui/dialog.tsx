"use client";

import { useTranslations } from "next-intl";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cva } from "class-variance-authority";
import { X } from "lucide-react";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactNode } from "react";

import { AutoHeight } from "@/lib/auto-height";
import { cn } from "@/lib/utils";
import { IconButton } from "@/components/ui/icon-button";

// @iminovart/ui dialog

// Спека: ./dialog.component.md. Остров по центру экрана поверх подложки scrim; тень shadow-100.

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

/** Подложка под Dialog и Sheet: bg-scrim (не bg-text/30 — в тёмной теме text светлый). */
export const scrimClasses =
  "fixed inset-0 z-50 bg-scrim backdrop-blur-100 animate-fade-in data-[state=closed]:animate-fade-out";

/** Крестик в углу Dialog и Sheet. */
export function OverlayCloseButton({ className }: { className?: string }) {
  const t = useTranslations("Ui");
  return (
    <DialogPrimitive.Close asChild>
      <IconButton label={t("close")} icon={<X />} size="s" tooltip={false} className={cn("absolute top-200 right-200", className)} />
    </DialogPrimitive.Close>
  );
}

const panelVariants = cva(
  [
    "pointer-events-auto relative max-h-full w-full overflow-y-auto",
    "rounded-400 bg-island p-200 text-text shadow-100 bp-200:p-300",
  ],
  { variants: { size: { m: "max-w-overlay-300", l: "max-w-overlay-400" } } },
);

export type DialogContentProps = Omit<ComponentProps<typeof DialogPrimitive.Content>, "asChild"> & {
  /** m — подтверждение, короткая форма; l — форма в две колонки, таблица-превью. */
  size?: "m" | "l";
  /** Крестик в правом верхнем углу. Убирать, только если в футере есть «Отмена». */
  showClose?: boolean;
  children: ReactNode;
};

/**
 * Окно диалога. Внутри — DialogHeader (DialogTitle обязателен), тело, DialogFooter.
 * Обёртка на весь экран центрирует остров и держит отступ от краёв; клики мимо острова
 * проходят на подложку и закрывают диалог.
 */
export const DialogContent = forwardRef<ComponentRef<typeof DialogPrimitive.Content>, DialogContentProps>(function DialogContent({ size = "m", showClose = true, className, children, ...props }: DialogContentProps, ref) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={scrimClasses} />
      <DialogPrimitive.Content
        className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-200 outline-none animate-overlay-in data-[state=closed]:animate-overlay-out"
        ref={ref}
        {...props}
      >
        {/* Высота плавно следует за содержимым: шаги формы, ошибки, раскрытие (#15). */}
        <AutoHeight className={cn(panelVariants({ size }), className)} innerClassName="flex flex-col gap-300">
          {children}
          {showClose && <OverlayCloseButton />}
        </AutoHeight>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
});

/** Заголовок и описание; справа оставлено место под крестик. */
export const DialogHeader = forwardRef<HTMLDivElement, ComponentProps<"div">>(function DialogHeader({ className, ...props }: ComponentProps<"div">, ref) {
  return <div className={cn("flex flex-col gap-100 pr-500", className)} ref={ref} {...props} />;
});

/** Кнопки: справа на desktop; на мобилке столбиком на всю ширину, главная — сверху. */
export const DialogFooter = forwardRef<HTMLDivElement, ComponentProps<"div">>(function DialogFooter({ className, ...props }: ComponentProps<"div">, ref) {
  return (
    <div
      className={cn("flex flex-col-reverse gap-100 *:w-full bp-100:flex-row bp-100:justify-end bp-100:*:w-auto", className)}
      ref={ref}
      {...props}
    />
  );
});

export const DialogTitle = forwardRef<ComponentRef<typeof DialogPrimitive.Title>, ComponentProps<typeof DialogPrimitive.Title>>(function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>, ref) {
  return <DialogPrimitive.Title className={cn("text-title-l text-text", className)} ref={ref} {...props} />;
});

export const DialogDescription = forwardRef<ComponentRef<typeof DialogPrimitive.Description>, ComponentProps<typeof DialogPrimitive.Description>>(function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>, ref) {
  return <DialogPrimitive.Description className={cn("text-body-m text-text-muted", className)} ref={ref} {...props} />;
});
