import { useTranslations } from "next-intl";
import { type ComponentProps, forwardRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui skeleton

// Спека: ./skeleton.component.md. Заглушка формы контента на время загрузки: bg-sunken, без анимации
// (в теме нет своей анимации мерцания; свои @keyframes в компонентах не пишем — DESIGN.md, Motion).

export type SkeletonProps = Omit<ComponentProps<"div">, "children"> & {
  /** text — строка текста (высота 200, rounded-100); block — картинка, график, поле; circle — аватар. */
  shape?: "text" | "block" | "circle";
};

const SHAPE = {
  text: "h-200 w-full rounded-100",
  block: "h-full min-h-500 w-full rounded-300",
  circle: "size-450 rounded-full",
} as const;

/** Один блок-заглушка: по нему бежит мягкий блик (#15). Скрыт от скринридера: о загрузке говорит SkeletonGroup. Размер — классами шкалы. */
export const Skeleton = forwardRef<HTMLDivElement, SkeletonProps>(function Skeleton({ shape = "text", className, ...props }: SkeletonProps, ref) {
  return <div aria-hidden="true" data-slot="skeleton" className={cn("shine shine-soft shrink-0 bg-sunken before:animate-shimmer", SHAPE[shape], className)} ref={ref} {...props} />;
});

export type SkeletonTextProps = {
  /** Сколько строк. Последняя короче — так читается абзац, а не полосы. */
  lines?: number;
  className?: string;
};

export function SkeletonText({ lines = 3, className }: SkeletonTextProps) {
  return (
    <div aria-hidden="true" className={cn("flex w-full flex-col gap-100", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={i === lines - 1 && lines > 1 ? "w-2/3" : undefined} />
      ))}
    </div>
  );
}

export type SkeletonGroupProps = Omit<ComponentProps<"div">, "children"> & {
  /** Что грузится, для скринридера: «Загрузка заказов». */
  label?: string;
  children: ReactNode;
};

/** Обёртка над заглушками одного блока: role=status, aria-busy и подпись для скринридера. */
export const SkeletonGroup = forwardRef<HTMLDivElement, SkeletonGroupProps>(function SkeletonGroup({ label, className, children, ...props }: SkeletonGroupProps, ref) {
  const t = useTranslations("Ui");
  label ??= t("loading");
  return (
    <div role="status" aria-busy="true" className={cn("flex flex-col gap-150", className)} ref={ref} {...props}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
});
