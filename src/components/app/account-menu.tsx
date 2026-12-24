"use client";

import { GraduationCap, LogOut, School, Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { type ReactElement, useState, useTransition } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { SheetClose } from "@/components/ui/sheet";
import type { StaffRole } from "@/lib/permissions";
import type { Plan, PlanUsage } from "@/lib/types";

const PLAN: Record<Plan, { name: string; tone: BadgeTone }> = {
  lite: { name: "Lite", tone: "neutral" },
  pro: { name: "Pro", tone: "success" },
  white_label: { name: "White-label", tone: "lilac" },
};

/** Роль вошедшего и аватар школы внизу бокового меню админки: кабинет студента, настройки школы и выход. Справа — действующий тариф. */
export function AccountMenu({
  slug,
  role,
  schoolName,
  signOut,
  plan,
}: {
  slug: string;
  role: StaffRole;
  schoolName: string;
  signOut: () => Promise<void>;
  plan: Pick<PlanUsage, "plan" | "state"> | null;
}) {
  const t = useTranslations("AccountMenu");
  const tTeam = useTranslations("TeamPage");
  const isAdmin = role === "admin";
  const [pending, start] = useTransition();
  // В мобильном меню переход по пункту должен закрыть панель. Сама она об этом не узнаёт,
  // а SheetClose вне панели использовать нельзя — поэтому смотрим, где стоит аватар.
  const [inSheet, setInSheet] = useState(false);

  const name = schoolName.trim() || t("school");

  const link = (href: string, icon: ReactElement, label: string) => {
    const item = (
      <DropdownMenuItem asChild>
        <Link href={href}>
          {icon}
          {label}
        </Link>
      </DropdownMenuItem>
    );
    return inSheet ? <SheetClose asChild>{item}</SheetClose> : item;
  };

  const planLink = plan ? (
    <Link
      href={`/${slug}/admin?tab=plan`}
      aria-label={t(plan.state === "expired" ? "planExpired" : "plan", { name: PLAN[plan.plan].name })}
      className="flex shrink-0 rounded-full transition duration-200 ease-100 active:scale-98 group-data-collapsed/sidebar:hidden"
    >
      <Badge tone={plan.state === "expired" ? "error" : plan.state === "grace" ? "warning" : PLAN[plan.plan].tone} icon={false}>
        {PLAN[plan.plan].name}
      </Badge>
    </Link>
  ) : null;

  return (
    <div ref={(node) => setInSheet(Boolean(node?.closest('[role="dialog"]')))} className="flex flex-col gap-100">
      <span className="flex min-w-0 group-data-collapsed/sidebar:hidden">
        <Badge tone={isAdmin ? "success" : "neutral"} icon={false}>
          {tTeam(`roles.${role}`)}
        </Badge>
      </span>
      <div className="flex items-center gap-100 group-data-collapsed/sidebar:justify-center">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("menu", { name })}
            className="flex w-full min-w-0 cursor-pointer items-center gap-150 rounded-200 text-left transition duration-200 ease-100 hover:bg-hover active:scale-98 group-data-collapsed/sidebar:w-auto"
          >
            <span aria-hidden="true" className="flex size-500 shrink-0 items-center justify-center rounded-full bg-primary text-title-m text-on-primary">
              {Array.from(name)[0].toUpperCase()}
            </span>
            <span className="min-w-0 truncate py-050 text-label-m group-data-collapsed/sidebar:hidden">{name}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {link(`/${slug}/courses`, <GraduationCap />, t("studentArea"))}
            {/* Настройки школы — только админу; сотруднику вместо них личные. */}
            {isAdmin ? link(`/${slug}/admin`, <School />, t("school")) : link(`/${slug}/admin/settings`, <Settings />, t("settings"))}
            <DropdownMenuItem disabled={pending} onSelect={() => start(signOut)}>
              <LogOut />
              {t("signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {planLink && inSheet ? <SheetClose asChild>{planLink}</SheetClose> : planLink}
      </div>
    </div>
  );
}
