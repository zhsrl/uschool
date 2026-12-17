"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { SidebarProvider } from "@/components/ui/sidebar";

// @iminovart/ui app-shell

// Спека: ./app-shell.pattern.md. Каркас приложения: Sidebar-остров слева, справа <main>
// не шире container-100. До bp-300 Sidebar уходит в Sheet, кнопку меню ставит PageHeader.

export type AppShellProps = {
  /** Навигация: <Sidebar label="…">…</Sidebar>. */
  sidebar: ReactNode;
  /** Содержимое страницы: PageHeader первым, дальше острова. */
  children: ReactNode;
  /** Классы <main>: например, другой gap. Отступы и ширину каркас держит сам. */
  className?: string;
  /** Открыть с меню, свёрнутым до значков. */
  defaultCollapsed?: boolean;
};

/** Раскладка любого экрана приложения с меню: админка, кабинет, Dashboard. */
export function AppShell({ sidebar, children, className, defaultCollapsed }: AppShellProps) {
  const t = useTranslations("Common");
  return (
    <SidebarProvider defaultCollapsed={defaultCollapsed}>
      <div className="relative flex min-h-dvh gap-150 bg-canvas px-150">
        {/* Первый Tab на странице: пропустить меню и попасть сразу в содержимое. */}
        <a
          href="#main"
          className="sr-only rounded-200 bg-primary px-200 py-150 text-label-m text-on-primary focus:not-sr-only focus:absolute focus:top-150 focus:left-150"
        >
          {t("skipToContent")}
        </a>
        {sidebar}
        <main
          id="main"
          tabIndex={-1}
          className={cn(
            "mx-auto flex w-full max-w-container-100 min-w-0 flex-1 flex-col gap-150 py-150 outline-none",
            className,
          )}
        >
          {children}
        </main>
      </div>
    </SidebarProvider>
  );
}
