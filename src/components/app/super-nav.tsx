"use client";

import { useTranslations } from "next-intl";
import { LogOut, School, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition, type MouseEvent } from "react";
import { Logo, LogoMark } from "@/components/app/logo";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sidebar, SidebarCollapseTrigger, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader, SidebarItem } from "@/components/ui/sidebar";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";

/** Боковое меню панели платформы: тот же вид, что у админки школы, с логотипом uschool. */
export function SuperNav({ email, signOut }: { email: string; signOut: () => Promise<void> }) {
  const t = useTranslations("Super");
  const path = usePathname();
  const [pending, start] = useTransition();
  const items = [
    { href: "/super", label: t("schools"), icon: <School />, active: path === "/super" || path.startsWith("/super/schools") },
    { href: "/super/settings", label: t("settings"), icon: <Settings />, active: path.startsWith("/super/settings") },
  ];
  // Свёрнутое меню (только desktop) гасит подписи; в мобильном Sheet оно всегда полное.
  const text = "transition-opacity duration-200 group-data-collapsed/sidebar:opacity-0";
  function remember(event: MouseEvent) {
    const button = (event.target as Element).closest("button");
    if (!button) return;
    const collapsed = button.getAttribute("aria-expanded") === "true";
    document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }
  return (
    // py-200 в свёрнутом виде: иначе логотип и аватар прижимаются к краям острова.
    <Sidebar label={t("panel")} className="data-collapsed:py-200">
      <SidebarHeader className="justify-between group-data-collapsed/sidebar:flex-col group-data-collapsed/sidebar:px-0">
        <div className="min-w-0 group-data-collapsed/sidebar:hidden">
          <Logo />
        </div>
        {/* Свёрнутое меню: знак uschool, а при наведении на него вместо знака проступает кнопка разворачивания. */}
        <div className="group/logo relative shrink-0 group-data-collapsed/sidebar:flex group-data-collapsed/sidebar:size-500 group-data-collapsed/sidebar:items-center group-data-collapsed/sidebar:justify-center">
          <div className="hidden max-w-full transition-opacity duration-200 ease-100 group-data-collapsed/sidebar:block group-data-collapsed/sidebar:group-hover/logo:opacity-0 group-data-collapsed/sidebar:group-has-focus-visible/logo:opacity-0">
            <LogoMark />
          </div>
          {/* Компонент не сообщает о переключении, поэтому ловим клик: aria-expanded здесь ещё прежний. */}
          <div
            className="transition-opacity duration-200 ease-100 group-data-collapsed/sidebar:absolute group-data-collapsed/sidebar:inset-0 group-data-collapsed/sidebar:flex group-data-collapsed/sidebar:items-center group-data-collapsed/sidebar:justify-center group-data-collapsed/sidebar:opacity-0 group-data-collapsed/sidebar:group-hover/logo:opacity-100 group-data-collapsed/sidebar:group-has-focus-visible/logo:opacity-100"
            onClickCapture={remember}
          >
            <SidebarCollapseTrigger />
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          {items.map((item) => (
            <SidebarItem key={item.href} asChild icon={item.icon} active={item.active}>
              <Link href={item.href}>
                <span className={text}>{item.label}</span>
              </Link>
            </SidebarItem>
          ))}
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="flex items-center gap-100 group-data-collapsed/sidebar:justify-center">
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("menu", { email })}
              className="flex w-full min-w-0 cursor-pointer items-center gap-150 rounded-200 text-left transition duration-200 ease-100 hover:bg-hover active:scale-98 group-data-collapsed/sidebar:w-auto"
            >
              <span aria-hidden="true" className="flex size-500 shrink-0 items-center justify-center rounded-full bg-primary text-title-m text-on-primary">
                {email.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 truncate py-050 text-label-m group-data-collapsed/sidebar:hidden">{email}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem disabled={pending} onSelect={() => start(signOut)}>
                <LogOut />
                {t("signOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
