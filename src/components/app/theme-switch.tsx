"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Card, CardAction, CardDescription, CardHeader, CardHeading, CardTitle } from "@/components/ui/card";
import { applyTheme, isDarkTheme, subscribeTheme, themeChoice, type ThemeChoice } from "@/lib/theme";
import { useSlidingIndicator } from "@/lib/use-sliding-indicator";

export function useDarkTheme() {
  // На сервере тема системы неизвестна: положение выставляется после гидрации.
  const dark = useSyncExternalStore(subscribeTheme, isDarkTheme, () => false);
  return [dark, (next: boolean) => applyTheme(next ? "dark" : "light")] as const;
}

const OPTIONS = [
  { value: "system", Icon: Monitor },
  { value: "light", Icon: Sun },
  { value: "dark", Icon: Moon },
] as const;

/** Пилюля из трёх значков, кружок переезжает к выбранному. */
function ThemeSwitcher() {
  const t = useTranslations("Theme");
  // До гидрации выбор неизвестен: ничего не отмечено, чтобы кружок не прыгал.
  const choice = useSyncExternalStore(subscribeTheme, themeChoice, () => null);
  const { ref, visible, box } = useSlidingIndicator<HTMLDivElement>('[role="radio"][aria-checked="true"]');
  return (
    <RadioGroup.Root
      ref={ref}
      aria-label={t("title")}
      orientation="horizontal"
      value={choice ?? ""}
      onValueChange={(value) => applyTheme(value as ThemeChoice)}
      data-indicator={visible || undefined}
      style={{
        "--indicator-x": box.x,
        "--indicator-y": box.y,
        "--indicator-w": box.w,
        "--indicator-h": box.h,
      }}
      className="group/theme relative flex gap-050 rounded-full bg-canvas p-050"
    >
      {visible ? <span aria-hidden="true" className="indicator rounded-full bg-primary" /> : null}
      {OPTIONS.map(({ value, Icon }) => (
        <RadioGroup.Item
          key={value}
          value={value}
          aria-label={t(value)}
          title={t(value)}
          className="relative flex size-500 cursor-pointer items-center justify-center rounded-full text-text-muted transition-colors duration-200 ease-100 hover:text-text aria-checked:bg-primary aria-checked:text-on-primary aria-checked:hover:text-on-primary group-data-indicator/theme:aria-checked:bg-transparent bp-200:size-400"
        >
          <Icon aria-hidden="true" className="size-250" />
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}

/** Блок настроек: переключатель справа, по центру заголовка с описанием. */
export function ThemeSection() {
  const t = useTranslations("Theme");
  return (
    <Card>
      <CardHeader className="flex-nowrap">
        <CardHeading className="flex-1">
          <CardTitle as="h2">{t("title")}</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeading>
        <CardAction>
          <ThemeSwitcher />
        </CardAction>
      </CardHeader>
    </Card>
  );
}
