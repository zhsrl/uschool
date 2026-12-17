"use client";

import { useTranslations } from "next-intl";
import { Slot, Slottable } from "@radix-ui/react-slot";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { type ComponentProps, createContext, forwardRef, type MouseEvent, type ReactNode, useContext, useState } from "react";

import { mergeRefs } from "@/lib/merge-refs";
import { useSlidingIndicator } from "@/lib/use-sliding-indicator";
import { cn } from "@/lib/utils";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

// @iminovart/ui sidebar

// Спека: ./sidebar.component.md. Навигация приложения — остров слева. До bp-300 остров
// скрыт, а то же содержимое открывается в Sheet слева по SidebarTrigger (DESIGN.md, Layout).

type SidebarState = {
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  inSheet: boolean;
  /** Остров свёрнут до иконок (desktop). */
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
};

const SidebarContext = createContext<SidebarState | null>(null);

function useSidebar(part: string): SidebarState {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error(`Iminovart: ${part} — только внутри SidebarProvider.`);
  return ctx;
}

/** Есть ли вокруг SidebarProvider: шапка страницы (PageHeader) ставит кнопку меню только в приложении с Sidebar. */
export function useHasSidebar(): boolean {
  return useContext(SidebarContext) !== null;
}

/** Общее состояние Sidebar и SidebarTrigger. Оборачивает раскладку приложения целиком. */
export function SidebarProvider({ children, defaultCollapsed = false }: { children: ReactNode; defaultCollapsed?: boolean }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  return (
    <SidebarContext.Provider value={{ mobileOpen, setMobileOpen, inSheet: false, collapsed, setCollapsed }}>
      {children}
    </SidebarContext.Provider>
  );
}

/** Подложка активного пункта переезжает к новому (#15). Один контейнер на весь остров: и между группами. */
function useActiveIndicator() {
  return useSlidingIndicator<HTMLElement>('[aria-current="page"]');
}

export type SidebarProps = Omit<ComponentProps<"aside">, "children"> & {
  /** Подпись навигации: название продукта или «Основное меню». Заголовок Sheet на мобилке. */
  label: string;
  children: ReactNode;
};

/**
 * Остров навигации шириной overlay-100, во всю высоту экрана минус отступы.
 * Ставится первой колонкой раскладки: `<div className="flex gap-150 px-150"><Sidebar/><main className="py-150"/></div>`.
 */
export const Sidebar = forwardRef<HTMLElement, SidebarProps>(function Sidebar({ label, className, children, ...props }: SidebarProps, ref) {
  const ctx = useSidebar("Sidebar");
  const desktop = useActiveIndicator();
  const mobile = useActiveIndicator();
  return (
    <>
      {/* Обёртка прилипает к верху и держит отступ py-150: остров во всю высоту экрана, не шире overlay-100. */}
      <div className="sticky top-0 hidden h-dvh shrink-0 py-150 bp-300:block">
        <aside
          ref={mergeRefs(desktop.ref, ref)}
          aria-label={label}
          data-collapsed={ctx.collapsed || undefined}
          data-indicator={desktop.visible || undefined}
          style={{
            "--indicator-x": desktop.box.x,
            "--indicator-y": desktop.box.y,
            "--indicator-w": desktop.box.w,
            "--indicator-h": desktop.box.h,
          }}
          className={cn(
            "group/sidebar relative flex h-full flex-col gap-300 overflow-x-hidden overflow-y-auto rounded-400 bg-island text-text",
            // Сворачивание до иконок (#15): ширина и отступы меняются плавно, подписи гаснут.
            "transition-all duration-300 ease-100",
            ctx.collapsed ? "w-800 p-100" : "w-overlay-100 p-200",
            className,
          )}
          {...props}
        >
          {desktop.visible ? <span aria-hidden="true" className="indicator rounded-200 bg-canvas" /> : null}
          {children}
        </aside>
      </div>
      <Sheet open={ctx.mobileOpen} onOpenChange={ctx.setMobileOpen}>
        <SheetContent side="left" aria-describedby={undefined} className="gap-300 p-200 bp-200:p-200">
          <SheetTitle className="sr-only">{label}</SheetTitle>
          <SidebarContext.Provider value={{ ...ctx, inSheet: true }}>
            <nav
              ref={mobile.ref}
              aria-label={label}
              data-indicator={mobile.visible || undefined}
              style={{
                "--indicator-x": mobile.box.x,
                "--indicator-y": mobile.box.y,
                "--indicator-w": mobile.box.w,
                "--indicator-h": mobile.box.h,
              }}
              className="group/sidebar relative flex flex-1 flex-col gap-300"
            >
              {mobile.visible ? <span aria-hidden="true" className="indicator rounded-200 bg-canvas" /> : null}
              {children}
            </nav>
          </SidebarContext.Provider>
        </SheetContent>
      </Sheet>
    </>
  );
});

export type SidebarTriggerProps = { label?: string; className?: string };

/** Кнопка «меню» в шапке экрана. Видна только до bp-300, где Sidebar свёрнут. */
export function SidebarTrigger({ label, className }: SidebarTriggerProps) {
  const t = useTranslations("Ui");
  label ??= t("openMenu");
  const ctx = useSidebar("SidebarTrigger");
  return (
    <IconButton
      label={label}
      icon={<Menu />}
      variant="secondary"
      tooltip={false}
      aria-expanded={ctx.mobileOpen}
      onClick={() => ctx.setMobileOpen(true)}
      className={cn("bp-300:hidden", className)}
    />
  );
}

export type SidebarCollapseTriggerProps = { className?: string };

/** Кнопка «свернуть / развернуть» остров до иконок. Только desktop (от bp-300); ставится в SidebarHeader или SidebarFooter. */
export function SidebarCollapseTrigger({ className }: SidebarCollapseTriggerProps) {
  const t = useTranslations("Ui");
  const ctx = useSidebar("SidebarCollapseTrigger");
  if (ctx.inSheet) return null;
  return (
    <IconButton
      label={ctx.collapsed ? t("expandMenu") : t("collapseMenu")}
      icon={ctx.collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
      size="s"
      aria-expanded={!ctx.collapsed}
      onClick={() => ctx.setCollapsed(!ctx.collapsed)}
      className={cn("hidden shrink-0 bp-300:inline-flex", className)}
    />
  );
}

/** Логотип и название продукта. В Sheet справа остаётся место под крестик. */
export const SidebarHeader = forwardRef<HTMLDivElement, ComponentProps<"div">>(function SidebarHeader({ className, ...props }: ComponentProps<"div">, ref) {
  const { inSheet } = useSidebar("SidebarHeader");
  return <div className={cn("flex min-h-500 items-center gap-150 px-100", inSheet && "pr-500", className)} ref={ref} {...props} />;
});

/** Основная часть с группами; растягивается, прижимая SidebarFooter к низу. */
export const SidebarContent = forwardRef<HTMLDivElement, ComponentProps<"div">>(function SidebarContent({ className, ...props }: ComponentProps<"div">, ref) {
  return <div className={cn("flex flex-1 flex-col gap-300", className)} ref={ref} {...props} />;
});

export const SidebarFooter = forwardRef<HTMLDivElement, ComponentProps<"div">>(function SidebarFooter({ className, ...props }: ComponentProps<"div">, ref) {
  return <div className={cn("mt-auto flex flex-col gap-050", className)} ref={ref} {...props} />;
});

export type SidebarGroupProps = Omit<ComponentProps<"div">, "title"> & {
  /** Подпись группы: «Магазин», «Настройки». Первую группу можно без подписи. */
  title?: string;
};

export const SidebarGroup = forwardRef<HTMLDivElement, SidebarGroupProps>(function SidebarGroup({ title, className, children, ...props }: SidebarGroupProps, ref) {
  return (
    <div role="group" aria-label={title} className={cn("flex flex-col gap-050", className)} ref={ref} {...props}>
      {title && (
        <p aria-hidden="true" className="px-150 pb-050 text-label-s text-text-subtle">
          {title}
        </p>
      )}
      <ul className="flex flex-col gap-050">{children}</ul>
    </div>
  );
});

export type SidebarItemProps = Omit<ComponentProps<"a">, "children"> & {
  /** Иконка lucide слева. Декоративная. */
  icon?: ReactNode;
  /** Текущий раздел: фон canvas и точка accent-text. */
  active?: boolean;
  /** Счётчик справа: Counter. */
  badge?: ReactNode;
  /** Ссылка роутера (Next.js Link) — `<SidebarItem asChild><Link href="/orders">Заказы</Link></SidebarItem>`. */
  asChild?: boolean;
  children: ReactNode;
};

/** Пункт навигации — ссылка. Клик в Sheet на мобилке закрывает меню. */
export const SidebarItem = forwardRef<HTMLAnchorElement, SidebarItemProps>(function SidebarItem({ icon, active, badge, asChild, className, children, onClick, ...props }: SidebarItemProps, ref) {
  const ctx = useSidebar("SidebarItem");
  const Comp = asChild ? Slot : "a";
  const icons = icon && (
    // Иконка оживает при наведении (#15): как у пунктов DropdownMenu.
    <span
      aria-hidden="true"
      className="inline-flex size-250 shrink-0 transition-transform duration-200 ease-100 group-hover/item:translate-x-050 group-hover/item:-rotate-8 *:size-full"
    >
      {icon}
    </span>
  );
  const end = (
    <>
      {badge && " "}
      {badge && <span className="ml-auto inline-flex shrink-0 transition-opacity duration-200 group-data-collapsed/sidebar:opacity-0">{badge}</span>}
      {active && (
        <span
          aria-hidden="true"
          className={cn("size-100 shrink-0 rounded-full bg-accent-text transition-opacity duration-200 group-data-collapsed/sidebar:opacity-0", !badge && "ml-auto")}
        />
      )}
    </>
  );
  return (
    <li>
      <Comp
        aria-current={active ? "page" : undefined}
        onClick={(e: MouseEvent<HTMLAnchorElement>) => {
          onClick?.(e);
          if (ctx.inSheet) ctx.setMobileOpen(false);
        }}
        className={cn(
          "group/item relative flex h-500 cursor-pointer items-center gap-150 rounded-200 px-150 text-label-m whitespace-nowrap text-text-muted",
          "transition-colors duration-200 ease-100 hover:bg-hover hover:text-text",
          active && "bg-canvas text-text hover:bg-canvas group-data-indicator/sidebar:bg-transparent",
          className,
        )}
        ref={ref}
        {...props}
      >
        {icons}
        {/* py-050: truncate обрезает по своей коробке, а строка label-m (16px) ниже букв с хвостиком («р», «у»). */}
        {asChild ? (
          <Slottable>{children}</Slottable>
        ) : (
          <span className="min-w-0 truncate py-050 transition-opacity duration-200 group-data-collapsed/sidebar:opacity-0">{children}</span>
        )}
        {end}
      </Comp>
    </li>
  );
});
