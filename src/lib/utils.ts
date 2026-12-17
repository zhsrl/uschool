import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// @iminovart/ui utils

/**
 * Шкалы темы Iminovart, которые tailwind-merge не знает сам.
 * Без них `cn("text-label-m", "text-text")` выбросил бы один из классов:
 * размер текста и цвет оба начинаются с `text-`.
 * Списки сверяются с собранной темой тестом `test/utils.test.ts`.
 */
export const THEME_SCALES = {
  text: [
    "display-l", "display-m", "display-s",
    "title-l", "title-m", "title-s",
    "heading-l", "heading-m", "heading-s",
    "body-l", "body-m", "body-s",
    "label-l", "label-m", "label-s",
    "caption", "code-m", "code-s",
  ],
  color: [
    "canvas", "island", "sunken", "hover", "divider",
    "text", "text-muted", "text-subtle",
    "primary", "primary-hover", "on-primary",
    "accent", "accent-hover", "on-accent", "accent-text", "accent-subtle",
    "success", "success-subtle", "warning", "warning-subtle",
    "error", "error-subtle", "info", "info-subtle",
    "tag-peach", "tag-peach-subtle", "tag-lilac", "tag-lilac-subtle",
    "chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8", "chart-other",
    "scrim",
  ],
  radius: ["050", "100", "200", "300", "400", "full"],
  shadow: ["100"],
  "font-weight": ["400", "500", "600"],
  breakpoint: ["bp-100", "bp-200", "bp-300", "bp-400"],
} as const;

const twMerge = extendTailwindMerge({
  override: {
    theme: {
      text: [...THEME_SCALES.text],
      color: [...THEME_SCALES.color],
      radius: [...THEME_SCALES.radius],
      shadow: [...THEME_SCALES.shadow],
      "font-weight": [...THEME_SCALES["font-weight"]],
      breakpoint: [...THEME_SCALES.breakpoint],
    },
  },
});

/** Склеивает классы; при конфликте побеждает последний (`cn("p-200", "p-300")` → `p-300`). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
