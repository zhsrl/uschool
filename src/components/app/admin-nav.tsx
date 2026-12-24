"use client";

import { BookOpen, KeyRound, Layers, UserCog, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountMenu } from "@/components/app/account-menu";
import { LogoMark, SchoolLogo } from "@/components/app/logo";
import { Sidebar, SidebarCollapseTrigger, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader, SidebarItem } from "@/components/ui/sidebar";
import { can, staffRole } from "@/lib/permissions";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";
import type { Membership, PlanUsage } from "@/lib/types";

export function AdminNav({
  slug,
  member,
  schoolName,
  logoUrl,
  shortLogoUrl,
  lightLogoUrl,
  shortLightLogoUrl,
  signOut,
  plan,
}: {
  slug: string;
  member: Pick<Membership, "role" | "permissions">;
  schoolName: string;
  logoUrl: string | null;
  shortLogoUrl: string | null;
  lightLogoUrl: string | null;
  shortLightLogoUrl: string | null;
  signOut: () => Promise<void>;
  plan: Pick<PlanUsage, "plan" | "state"> | null;
}) {
  const t = useTranslations("Nav");
  const path = usePathname();
  const root = `/${slug}/admin`;
  const items = [
    {
      href: `${root}/courses`,
      need: "content" as const,
      label: t("courses"),
      icon: <BookOpen />,
      active: path.startsWith(`${root}/courses`) || path.startsWith(`${root}/lessons`),
    },
    { href: `${root}/students`, need: "students" as const, label: t("students"), icon: <Users />, active: path.startsWith(`${root}/students`) },
    { href: `${root}/streams`, need: "students" as const, label: t("streams"), icon: <Layers />, active: path.startsWith(`${root}/streams`) },
    { href: `${root}/access`, need: "access" as const, label: t("access"), icon: <KeyRound />, active: path.startsWith(`${root}/access`) },
    { href: `${root}/team`, need: "admin" as const, label: t("team"), icon: <UserCog />, active: path.startsWith(`${root}/team`) },
  ].filter((item) => can(member, item.need));
  // Свёрнутое меню (только desktop) гасит подписи; в мобильном Sheet оно всегда полное.
  const text = "transition-opacity duration-200 group-data-collapsed/sidebar:opacity-0";
  function remember(event: React.MouseEvent) {
    const button = (event.target as Element).closest("button");
    if (!button) return;
    const collapsed = button.getAttribute("aria-expanded") === "true";
    document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }
  return (
    // py-200 в свёрнутом виде: иначе логотип и аватар прижимаются к краям острова.
    <Sidebar label={t("adminLabel", { school: schoolName })} className="data-collapsed:py-200">
      <SidebarHeader className="justify-between group-data-collapsed/sidebar:flex-col group-data-collapsed/sidebar:px-0">
        <div className="min-w-0 group-data-collapsed/sidebar:hidden">
          <SchoolLogo school={{ name: schoolName, logo_url: logoUrl, logo_light_url: lightLogoUrl }} />
        </div>
        {/* Свёрнутое меню: короткий логотип, а при наведении на него вместо логотипа проступает кнопка разворачивания. */}
        <div className="group/logo relative shrink-0 group-data-collapsed/sidebar:flex group-data-collapsed/sidebar:size-500 group-data-collapsed/sidebar:items-center group-data-collapsed/sidebar:justify-center">
          <div className="hidden max-w-full transition-opacity duration-200 ease-100 group-data-collapsed/sidebar:block group-data-collapsed/sidebar:group-hover/logo:opacity-0 group-data-collapsed/sidebar:group-has-focus-visible/logo:opacity-0">
            {/* Своих логотипов нет — знак uschool: полный логотип в узкое меню не помещается. */}
            {shortLogoUrl || logoUrl || shortLightLogoUrl || lightLogoUrl ? (
              <SchoolLogo
                school={{ name: schoolName, logo_url: shortLogoUrl ?? logoUrl, logo_light_url: shortLightLogoUrl ?? shortLogoUrl ?? lightLogoUrl }}
              />
            ) : (
              <LogoMark />
            )}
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
        <AccountMenu slug={slug} role={staffRole(member)} schoolName={schoolName} signOut={signOut} plan={plan} />
      </SidebarFooter>
    </Sidebar>
  );
}
