"use client";

import { cn } from "@/lib/utils";
import * as RadioGroup from "@radix-ui/react-radio-group";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Card, CardAction, CardDescription, CardHeader, CardHeading, CardTitle } from "@/components/ui/card";
import { LOCALE_COOKIE, type Locale } from "@/i18n/config";
import { useSlidingIndicator } from "@/lib/use-sliding-indicator";

// Каждый язык подписан на нём самом, чтобы его нашёл тот, кто не читает на текущем.
const OPTIONS: { value: Locale; short: string; label: string }[] = [
  { value: "kk", short: "Қаз", label: "Қазақша" },
  { value: "ru", short: "Рус", label: "Русский" },
  { value: "en", short: "Eng", label: "English" },
];

/** Пилюля из трёх языков, такая же, как переключатель темы. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const t = useTranslations("Language");
  const router = useRouter();
  const [, start] = useTransition();
  // Кружок переезжает сразу, не дожидаясь, пока сервер отдаст тексты на новом языке.
  const [choice, setChoice] = useState<Locale>(useLocale());
  const { ref, visible, box } = useSlidingIndicator<HTMLDivElement>('[role="radio"][aria-checked="true"]');

  function choose(locale: Locale) {
    setChoice(locale);
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
    start(() => router.refresh());
  }

  return (
    <RadioGroup.Root
      ref={ref}
      aria-label={t("title")}
      orientation="horizontal"
      value={choice}
      onValueChange={(value) => choose(value as Locale)}
      data-indicator={visible || undefined}
      style={{
        "--indicator-x": box.x,
        "--indicator-y": box.y,
        "--indicator-w": box.w,
        "--indicator-h": box.h,
      }}
      className={cn("group/language relative flex gap-050 rounded-full bg-canvas p-050", className)}
    >
      {visible ? <span aria-hidden="true" className="indicator rounded-full bg-primary" /> : null}
      {OPTIONS.map(({ value, short, label }) => (
        <RadioGroup.Item
          key={value}
          value={value}
          lang={value}
          aria-label={label}
          title={label}
          className="relative flex h-500 cursor-pointer items-center justify-center rounded-full px-100 text-label-m text-text-muted transition-colors duration-200 ease-100 hover:text-text aria-checked:bg-primary aria-checked:text-on-primary aria-checked:hover:text-on-primary group-data-indicator/language:aria-checked:bg-transparent bp-200:h-400 bp-200:px-150"
        >
          <span className="relative">{short}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}

export function LanguageSection() {
  const t = useTranslations("Language");
  return (
    <Card>
      <CardHeader className="flex-nowrap">
        <CardHeading className="min-w-0 flex-1">
          <CardTitle as="h2">{t("title")}</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeading>
        <CardAction>
          <LanguageSwitcher />
        </CardAction>
      </CardHeader>
    </Card>
  );
}
