import type { ReactElement } from "react";

// @iminovart/ui spinner

/**
 * Индикатор загрузки для Button и IconButton: дуга с animate-spin.
 * При prefers-reduced-motion базовый слой темы её останавливает. Размер задаёт обёртка (*:size-full).
 */
export function Spinner(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="animate-spin">
      <path d="M21 12a9 9 0 1 1-6.22-8.56" />
    </svg>
  );
}

/**
 * Галочка успеха: прорисовывается линией (animate-draw-fast) — Button success, ProductCard «В корзине».
 * Размер задаёт обёртка (*:size-full).
 */
export function DrawnCheck(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" className="animate-draw-fast" />
    </svg>
  );
}
