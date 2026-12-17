"use client";

import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { type ComponentPropsWithoutRef, type ElementType, forwardRef, Fragment, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// @iminovart/ui breadcrumb

// Спека: ./breadcrumb.component.md. Один компонент со списком пунктов, как Pagination:
// экран передаёт путь, середину на мобилке компонент сворачивает сам.

export type BreadcrumbItem = {
  /** Название раздела: «База знаний», «Люди». */
  label: ReactNode;
  /** Адрес раздела. У последнего пункта (текущая страница) не нужен. */
  href?: string;
};

export type BreadcrumbProps = Omit<ComponentPropsWithoutRef<"nav">, "children"> & {
  /** Путь от корня до текущей страницы. Последний пункт — текущая страница, он не ссылка. */
  items: BreadcrumbItem[];
  /**
   * Компонент ссылки роутера (`Link` из Next.js): получает `href`, `className` и `children`.
   * Без него — обычный `<a>`.
   */
  linkComponent?: ElementType;
  /** Подпись навигации для скринридера. */
  label?: string;
};

/** Какие пункты сворачиваются в «…» на мобилке: всё между первым и родителем текущей страницы, если пунктов 4 и больше. */
export function collapsedRange(count: number): [start: number, end: number] | null {
  return count >= 4 ? [1, count - 2] : null;
}

const linkClasses = cn(
  "rounded-100 text-text-muted transition-colors duration-200 ease-100 hover:text-text",
  "underline-offset-4 hover:underline",
);

function Chevron() {
  return <ChevronRight aria-hidden="true" className="size-200 shrink-0 text-text-subtle" />;
}

/**
 * Путь к странице над заголовком: «База знаний › Люди › Отдел дизайна».
 * От 4 пунктов на мобилке (до bp-100) середина сворачивается в «…» с меню скрытых разделов.
 */
export const Breadcrumb = forwardRef<HTMLElement, BreadcrumbProps>(function Breadcrumb(
  { items, linkComponent: Link = "a", label, className, ...rest }: BreadcrumbProps,
  ref,
) {
  const t = useTranslations("Ui");
  label ??= t("breadcrumb");
  if (items.length === 0) return null;
  const last = items.length - 1;
  const range = collapsedRange(items.length);
  const hidden = range ? items.slice(range[0], range[1]) : [];

  return (
    <nav ref={ref} aria-label={label} className={className} {...rest}>
      <ol className="flex min-w-0 flex-wrap items-center gap-x-100 gap-y-050 text-body-s">
        {items.map((item, i) => {
          const current = i === last;
          const collapsed = range !== null && i >= range[0] && i < range[1];
          return (
            <Fragment key={i}>
              {/* «…» встаёт на место первого скрытого пункта и видна только на мобилке. */}
              {range !== null && i === range[0] ? (
                <li className="inline-flex items-center gap-x-100 bp-100:hidden">
                  <Chevron />
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={t("showHidden")}
                      className={cn(linkClasses, "cursor-pointer px-050 hover:bg-hover hover:no-underline")}
                    >
                      …
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      {hidden.map((h, j) => (
                        <DropdownMenuItem key={j} asChild>
                          <Link href={h.href}>{h.label}</Link>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ) : null}
              <li className={cn("inline-flex min-w-0 items-center gap-x-100", collapsed && "hidden bp-100:inline-flex")}>
                {i > 0 ? <Chevron /> : null}
                {current || item.href === undefined ? (
                  <span aria-current={current ? "page" : undefined} className={cn("truncate", current ? "text-text" : "text-text-muted")}>
                    {item.label}
                  </span>
                ) : (
                  <Link href={item.href} className={cn(linkClasses, "truncate")}>
                    {item.label}
                  </Link>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
});
