"use client";

import { useTranslations } from "next-intl";
import { Menu, ShoppingBag } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { Counter } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

// @iminovart/ui app-header

// Спека: ./app-header.component.md. Шапка сайта без сайдбара (магазин, лендинг): остров во всю
// ширину контента. Слева логотип, разделы — в строку с bp-300, до него — в Sheet слева за кнопкой меню.
// Справа действия: поиск, профиль, корзина (CartButton со счётчиком).

export type AppHeaderNavItem = {
  label: string;
  href: string;
  /** Текущий раздел: фон canvas, aria-current="page". */
  active?: boolean;
};

export type AppHeaderProps = {
  /** Логотип и название: <><Logo /> Ромашка</>. Становится ссылкой на главную. */
  brand: ReactNode;
  /** Куда ведёт логотип. По умолчанию «/». */
  homeHref?: string;
  /** Подпись ссылки логотипа для скринридера, если в brand только картинка: «Ромашка, на главную». */
  brandLabel?: string;
  /** Разделы сайта: 3–6 пунктов. */
  nav?: readonly AppHeaderNavItem[];
  /** Поиск по сайту: Input type="search" size="s". С bp-300 — в строке, до него — второй строкой. */
  search?: ReactNode;
  /** Справа: IconButton ghost и CartButton — не больше трёх. Главной кнопки (primary) в шапке нет. */
  actions?: ReactNode;
  /**
   * Шапка прилипает к верху, прячется при прокрутке вниз и возвращается при прокрутке вверх (#15).
   * Освобождает место на мобилке. Без него шапка прокручивается вместе со страницей.
   */
  hideOnScroll?: boolean;
  className?: string;
};

/** true, пока страницу листают вниз (дальше 80px от верха); вверх — сразу false. */
function useHiddenOnScroll(enabled: boolean): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 4) return;
      setHidden(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [enabled]);
  return enabled && hidden;
}

function NavLink({ item, onNavigate }: { item: AppHeaderNavItem; onNavigate?: () => void }) {
  return (
    <a
      href={item.href}
      aria-current={item.active ? "page" : undefined}
      onClick={onNavigate}
      className={cn(
        "flex h-500 items-center rounded-200 px-150 text-label-m transition duration-200 ease-100",
        item.active ? "bg-canvas text-text" : "text-text-muted hover:bg-text/8 hover:text-text",
      )}
    >
      {item.label}
    </a>
  );
}

export function AppHeader({ brand, homeHref = "/", brandLabel, nav, search, actions, hideOnScroll = false, className }: AppHeaderProps) {
  const t = useTranslations("Ui");
  const [open, setOpen] = useState(false);
  const hidden = useHiddenOnScroll(hideOnScroll && !open);
  const hasNav = nav !== undefined && nav.length > 0;

  return (
    <header
      data-hidden={hidden || undefined}
      className={cn(
        "flex flex-wrap items-center gap-x-200 gap-y-150 rounded-400 bg-island px-150 py-150 bp-200:px-200",
        hideOnScroll && "sticky top-150 z-40 transition duration-300 ease-100 focus-within:translate-y-0 focus-within:opacity-100",
        hidden && "-translate-y-full opacity-0",
        className,
      )}
    >
      {hasNav && (
        <>
          <IconButton
            label={t("openMenu")}
            icon={<Menu />}
            tooltip={false}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="bp-300:hidden"
          />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent side="left" aria-describedby={undefined}>
              <SheetHeader>
                <SheetTitle>{t("menu")}</SheetTitle>
              </SheetHeader>
              <nav aria-label={t("sections")}>
                <ul className="flex flex-col gap-050">
                  {nav.map((item) => (
                    <li key={item.href}>
                      <NavLink item={item} onNavigate={() => setOpen(false)} />
                    </li>
                  ))}
                </ul>
              </nav>
            </SheetContent>
          </Sheet>
        </>
      )}

      <a
        href={homeHref}
        aria-label={brandLabel}
        className="flex min-w-0 items-center gap-100 rounded-200 text-title-m text-text"
      >
        {brand}
      </a>

      {hasNav && (
        <nav aria-label={t("sections")} className="hidden bp-300:block">
          <ul className="flex items-center gap-050">
            {nav.map((item) => (
              <li key={item.href}>
                <NavLink item={item} />
              </li>
            ))}
          </ul>
        </nav>
      )}

      {search && (
        // До bp-300 — отдельной строкой во всю ширину, после — в строке, до 360px.
        <div className="order-last w-full bp-300:order-none bp-300:ml-auto bp-300:w-overlay-200">{search}</div>
      )}

      {actions && <div className={cn("ml-auto flex items-center gap-050", search && "bp-300:ml-0")}>{actions}</div>}
    </header>
  );
}

export type CartButtonProps = {
  /** Сколько товаров в корзине (штук). 0 — без счётчика. */
  count: number;
  /** Страница корзины. Без него — кнопка (например, открывает Sheet с корзиной). */
  href?: string;
  onClick?: () => void;
};

/** Корзина в шапке: иконка и счётчик primary. Подпись для скринридера включает число. */
export function CartButton({ count, href, onClick }: CartButtonProps) {
  const t = useTranslations("Ui");
  const label = count > 0 ? t("cartCount", { count }) : t("cart");
  const icon = <ShoppingBag />;
  return (
    <span className="relative inline-flex">
      {href ? (
        <IconButton asChild label={label} icon={icon} tooltip={false}>
          <a href={href} onClick={onClick} />
        </IconButton>
      ) : (
        <IconButton label={label} icon={icon} tooltip={false} onClick={onClick} />
      )}
      {count > 0 && (
        <span aria-hidden="true" className="pointer-events-none absolute -top-050 -right-050">
          <Counter value={count} />
        </span>
      )}
    </span>
  );
}
