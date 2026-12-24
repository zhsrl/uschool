"use client";

import { useTranslations } from "next-intl";
import { LogOut, Moon, Settings, Sun, User } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { useDarkTheme } from "@/components/app/theme-switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth-actions";

/** Аватар в шапке кабинета: профиль, тема и выход. Сотрудникам — ещё переход в админку. */
export function StudentActions({ slug, adminHref }: { slug: string; adminHref: string | null }) {
  const t = useTranslations("StudentMenu");
  const tProfile = useTranslations("Profile");
  const tAccount = useTranslations("AccountMenu");
  const [pending, start] = useTransition();
  const [dark, setDark] = useDarkTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("menu")}
        className="flex size-500 shrink-0 cursor-pointer items-center justify-center rounded-full bg-sunken text-text transition duration-200 ease-100 hover:bg-hover active:scale-98"
      >
        <User aria-hidden="true" className="size-250" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/${slug}/profile`}>
            <User />
            {tProfile("title")}
          </Link>
        </DropdownMenuItem>
        {adminHref ? (
          <DropdownMenuItem asChild>
            <Link href={adminHref}>
              <Settings />
              {t("admin")}
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => setDark(!dark)}>
          {dark ? <Sun /> : <Moon />}
          {t("toggleTheme")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={pending} onSelect={() => start(() => signOut(slug))}>
          <LogOut />
          {tAccount("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
