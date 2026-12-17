"use client";

import { useSyncExternalStore } from "react";

// @iminovart/ui use-reduced-motion

// Отдельно от lib/utils: utils (cn) импортируют серверные компоненты, а хук там ломает сборку Next.js.

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(reducedMotionQuery);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** true, если пользователь просил меньше движения: анимации, которые CSS базового слоя не гасит (Recharts, SVG). */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(reducedMotionQuery).matches : false),
    () => true,
  );
}

/**
 * Длительность из CSS-токена в миллисекундах для Web Animations API (#48).
 * Токены записаны в секундах («.3s»), поэтому parseFloat напрямую дал бы 0.3 мс — анимация мгновенная.
 */
export function cssTime(value: string, fallbackMs: number): number {
  const v = value.trim();
  const n = Number.parseFloat(v);
  if (!Number.isFinite(n)) return fallbackMs;
  return v.endsWith("ms") ? n : v.endsWith("s") ? n * 1000 : n;
}

/** Токен длительности (`--iv-duration-300`) с корня документа, в миллисекундах. */
export function durationToken(name: string, fallbackMs: number): number {
  if (typeof document === "undefined") return fallbackMs;
  return cssTime(getComputedStyle(document.documentElement).getPropertyValue(name), fallbackMs);
}
