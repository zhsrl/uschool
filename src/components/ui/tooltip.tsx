"use client";

import { useTranslations } from "next-intl";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { Info } from "lucide-react";
import { useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui tooltip

// Спека: ./tooltip.component.md. Короткая подсказка к элементу: тёмная плашка primary без тени.

/** Задержка показа: курсор, пролетевший мимо, подсказку не вызывает. */
export const TOOLTIP_DELAY = 500;

export type TooltipProps = Omit<ComponentProps<typeof TooltipPrimitive.Root>, "children"> & {
  /** Текст подсказки: одна короткая фраза без действий и ссылок. */
  content: ReactNode;
  /** Элемент, к которому подсказка: кнопка, ссылка, иконка с tabIndex. Один, без обёртки. */
  children: ReactElement;
  /** Сторона показа; при нехватке места Radix переворачивает её сам. */
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  className?: string;
};

// «Тёплые» подсказки (#15): после закрытия одной соседние 600ms открываются сразу
// и въезжают со стороны предыдущей — как будто одна подсказка переезжает по тулбару.
const WARM_MS = 600;
let warmUntil = 0;
let lastCenter: number | null = null;

/** Подсказка при наведении и фокусе с клавиатуры. `content` — только текст: кнопки внутри недоступны. */
export function Tooltip({ content, children, side = "top", align = "center", className, delayDuration = TOOLTIP_DELAY, onOpenChange, ...root }: TooltipProps) {
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [warm, setWarm] = useState(false);
  const [glideFrom, setGlideFrom] = useState<string | undefined>(undefined);
  const center = () => {
    const r = trigger.current?.getBoundingClientRect();
    return r ? r.left + r.width / 2 : null;
  };
  return (
    // Свой провайдер у каждой подсказки: в приложение не нужно ничего ставить заранее.
    <TooltipPrimitive.Provider delayDuration={warm ? 0 : delayDuration}>
      <TooltipPrimitive.Root
        {...root}
        onOpenChange={(open) => {
          const c = center();
          if (open) {
            const glide = Date.now() < warmUntil && lastCenter !== null && c !== null && side !== "left" && side !== "right";
            setGlideFrom(glide ? `${lastCenter! - c!}px` : undefined);
          } else {
            warmUntil = Date.now() + WARM_MS;
            lastCenter = c;
          }
          onOpenChange?.(open);
        }}
      >
        <TooltipPrimitive.Trigger ref={trigger} asChild onPointerEnter={() => setWarm(Date.now() < warmUntil)}>
          {children}
        </TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            align={align}
            sideOffset={6}
            collisionPadding={8}
            style={{ "--glide-from": glideFrom }}
            className={cn(
              "z-50 max-w-overlay-100 rounded-100 bg-primary px-100 py-050 text-body-s text-on-primary select-none",
              "origin-[var(--radix-tooltip-content-transform-origin)] data-[state=closed]:animate-pop-out",
              glideFrom ? "animate-glide-in" : "animate-pop-in",
              className,
            )}
          >
            {content}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}

export type InfoHintProps = {
  /** Пояснение «что это»: одна-две короткие фразы. */
  content: ReactNode;
  /** Имя кнопки для скринридера: «Пояснение: Выручка». Сам текст пояснения читается через aria-describedby. */
  label?: string;
  side?: TooltipProps["side"];
  align?: TooltipProps["align"];
  className?: string;
};

/**
 * Иконка ⓘ с пояснением рядом с подписью (KpiCard, заголовок колонки Table, #41).
 * Наведение и фокус — как у Tooltip; нажатие тоже открывает пояснение, чтобы оно было доступно на мобилке, где наведения нет.
 */
export function InfoHint({ content, label, side, align, className }: InfoHintProps) {
  const t = useTranslations("Ui");
  label ??= t("hint");
  const [open, setOpen] = useState(false);
  return (
    <Tooltip content={content} side={side} align={align} open={open} onOpenChange={setOpen}>
      <button
        type="button"
        aria-label={label}
        data-slot="info-hint"
        // preventDefault — чтобы Radix не закрыл подсказку тем же нажатием, которым её открыли.
        onClick={(e) => {
          e.preventDefault();
          setOpen(true);
        }}
        className={cn(
          "relative inline-flex size-200 shrink-0 cursor-help items-center justify-center rounded-full text-text-subtle transition-colors duration-200 hover:text-text",
          // Зона нажатия 32px на мобилке при иконке 16px.
          "after:absolute after:-inset-100",
          className,
        )}
      >
        <Info aria-hidden="true" className="size-full" />
      </button>
    </Tooltip>
  );
}
