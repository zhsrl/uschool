"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { SidebarTrigger, useHasSidebar } from "@/components/ui/sidebar";

// @iminovart/ui page-header

// Спека: ./page-header.pattern.md. Заголовок экрана лежит прямо на canvas, не в острове:
// это подпись к островам ниже. Внутри AppShell слева сама встаёт кнопка меню (до bp-300).

export type PageHeaderProps = {
  /** Название экрана: «Заказы», «Обзор». Единственный h1 страницы. */
  title: string;
  /** Одна строка пояснения: период, магазин, число записей. */
  description?: ReactNode;
  /** Действия справа: не больше одной primary-кнопки, остальные secondary или ghost. */
  actions?: ReactNode;
  className?: string;
};

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  const hasSidebar = useHasSidebar();
  return (
    <header className={cn("flex flex-wrap items-start justify-between gap-x-300 gap-y-150 pt-100 pb-050", className)}>
      <div className="flex min-w-0 flex-1 items-start gap-150">
        {hasSidebar && <SidebarTrigger className="shrink-0" />}
        {/* min-h-500: одна строка заголовка стоит по центру кнопки меню и кнопок справа. */}
        <div className="flex min-h-500 min-w-0 flex-col justify-center gap-050">
          <h1 className="text-heading-m wrap-break-word text-text bp-200:text-heading-l">{title}</h1>
          {description && <p className="text-body-m text-text-muted">{description}</p>}
        </div>
      </div>
      {/* До bp-200 действия — своей строкой под заголовком: иначе длинное слово заголовка уезжает под кнопку (#33). */}
      {actions && <div className="flex w-full flex-wrap items-center gap-100 bp-200:w-auto">{actions}</div>}
    </header>
  );
}
