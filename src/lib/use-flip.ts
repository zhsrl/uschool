"use client";

import { useLayoutEffect, useRef } from "react";

import { durationToken } from "@/lib/use-reduced-motion";

// @iminovart/ui use-flip

/**
 * Перестановка без рывка (#15): после смены порядка дети контейнера плавно переезжают на новые места
 * (приём FLIP). Нужен для сортировки строк таблицы и списков. React переиспользует DOM-узлы
 * строк с ключами, поэтому старую позицию узла сравниваем с новой и проигрываем разницу.
 */
// Тип ref не пишем явно: в React 18 и 19 у useRef разные типы, вывод подходит обоим (#32).
export function useFlip<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const positions = useRef(new WeakMap<Element, number>());

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const style = getComputedStyle(document.documentElement);
    const easing = style.getPropertyValue("--iv-ease-100").trim() || "ease-out";
    const duration = durationToken("--iv-duration-300", 300);
    for (const child of Array.from(root.children)) {
      const top = (child as HTMLElement).getBoundingClientRect().top;
      const before = positions.current.get(child);
      positions.current.set(child, top);
      if (before === undefined || reduced || typeof child.animate !== "function") continue;
      const dy = before - top;
      if (Math.abs(dy) < 1) continue;
      child.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration, easing });
    }
  });

  return ref;
}
