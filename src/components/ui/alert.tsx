"use client";

import { useTranslations } from "next-intl";
import { cva } from "class-variance-authority";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { type ComponentProps, forwardRef, type ReactNode, useState } from "react";

import { cn } from "@/lib/utils";
import { IconButton } from "@/components/ui/icon-button";

// @iminovart/ui alert

// Спека: ./alert.component.md. Сообщение на странице, которое не исчезает само (в отличие от Toast):
// пастельная плашка тона *-subtle, иконка и заголовок цветом тона, текст — text (#35, вариант A автора).

export type AlertTone = "neutral" | "success" | "warning" | "error";

export const alertVariants = cva("flex w-full min-w-0 items-start gap-150 rounded-300 p-200 text-text", {
  variants: {
    tone: {
      neutral: "bg-sunken",
      success: "bg-success-subtle",
      warning: "bg-warning-subtle",
      error: "bg-error-subtle",
    },
  },
  defaultVariants: { tone: "neutral" },
});

const toneText: Record<AlertTone, string> = {
  neutral: "text-text-muted",
  success: "text-success",
  warning: "text-warning",
  error: "text-error",
};

const titleText: Record<AlertTone, string> = {
  neutral: "text-text",
  success: "text-success",
  warning: "text-warning",
  error: "text-error",
};

const toneIcon: Record<AlertTone, ReactNode> = {
  neutral: <Info />,
  success: <CircleCheck />,
  warning: <TriangleAlert />,
  error: <CircleAlert />,
};

export type AlertProps = Omit<ComponentProps<"div">, "title" | "children"> & {
  /** neutral — пояснение и последствия; success — получилось; warning — сделано не всё, нужно действие; error — не получилось. */
  tone?: AlertTone;
  /** Главная мысль одной строкой: «Не удалось загрузить CSV». */
  title: ReactNode;
  /** Подробности и что делать дальше. */
  children?: ReactNode;
  /** Своя иконка вместо иконки тона. */
  icon?: ReactNode;
  /** Действие под текстом: одна Button size="s", обычно secondary. */
  action?: ReactNode;
  /** Показывает крестик. Плашка закрывается сама, onClose — сообщить приложению. */
  onClose?: () => void;
  /** Подпись крестика для скринридера. */
  closeLabel?: string;
};

/** Плашка на странице: остаётся, пока её не закроют или пока не исправят причину. */
export const Alert = forwardRef<HTMLDivElement, AlertProps>(function Alert(
  { tone = "neutral", title, children, icon, action, onClose, closeLabel, className, onAnimationEnd, ...props }: AlertProps,
  ref,
) {
  const t = useTranslations("Ui");
  closeLabel ??= t("close");
  const [state, setState] = useState<"open" | "closing" | "closed">("open");
  if (state === "closed") return null;
  return (
    <div
      ref={ref}
      // Ошибку и предупреждение объявляем сразу, остальное — когда скринридер освободится.
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      data-state={state}
      className={cn(alertVariants({ tone }), "animate-enter data-[state=closing]:animate-exit", className)}
      onAnimationEnd={(event) => {
        // Без анимации (prefers-reduced-motion) animationend всё равно приходит: длительность почти 0.
        if (state === "closing" && event.target === event.currentTarget) {
          setState("closed");
          onClose?.();
        }
        onAnimationEnd?.(event);
      }}
      {...props}
    >
      <span aria-hidden="true" className={cn("inline-flex size-250 shrink-0 *:size-full", toneText[tone])}>
        {icon ?? toneIcon[tone]}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-050">
        <p className={cn("text-label-m", titleText[tone])}>{title}</p>
        {children ? <div className="text-body-s text-text">{children}</div> : null}
        {action ? <div className="mt-100 flex flex-wrap gap-100">{action}</div> : null}
      </div>
      {onClose ? (
        <IconButton
          label={closeLabel}
          icon={<X />}
          size="s"
          tooltip={false}
          className="-my-050 -mr-050 shrink-0 text-text-muted hover:bg-transparent hover:text-text"
          onClick={() => setState("closing")}
        />
      ) : null}
    </div>
  );
});
