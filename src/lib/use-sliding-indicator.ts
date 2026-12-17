"use client";

import { useLayoutEffect, useRef, useState } from "react";

// @iminovart/ui use-sliding-indicator

/**
 * Плашка, которая переезжает к активному пункту (#15): Tabs, Pagination, Sidebar, сегменты RadioGroup.
 * Хук меряет активный элемент внутри контейнера и отдаёт координаты; контейнер передаёт их
 * CSS-переменными (линтер пускает в style только литерал с --переменными):
 * style={{ "--indicator-x": box.x, "--indicator-y": box.y, "--indicator-w": box.w, "--indicator-h": box.h }}.
 * Активный пункт ищется по селектору; смену ловит MutationObserver (Radix меняет атрибуты сам),
 * размер — ResizeObserver. До первого замера плашка скрыта, чтобы не «прилетать» из угла.
 */
export function useSlidingIndicator<T extends HTMLElement>(
  selector: string,
// Тип ref не пишем явно: в React 18 и 19 у useRef разные типы, вывод подходит обоим (#32).
) {
  const ref = useRef<T | null>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const measure = () => {
      const active = root.querySelector<HTMLElement>(selector);
      if (!active) return setBox(null);
      setBox({ x: active.offsetLeft, y: active.offsetTop, w: active.offsetWidth, h: active.offsetHeight });
    };
    measure();
    const mutations = new MutationObserver(measure);
    mutations.observe(root, { subtree: true, attributes: true, attributeFilter: ["data-state", "data-highlighted", "aria-checked", "aria-current", "aria-selected"] });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(root);
    return () => {
      mutations.disconnect();
      resize?.disconnect();
    };
  }, [selector]);

  const px = (n: number | undefined) => `${n ?? 0}px`;
  return { ref, box: { x: px(box?.x), y: px(box?.y), w: px(box?.w), h: px(box?.h) }, visible: box !== null };
}

// CSS-переменные в style={{ "--indicator-x": … }}: правило no-inline-style пускает только их.
declare module "react" {
  interface CSSProperties {
    [variable: `--${string}`]: string | number | undefined;
  }
}
