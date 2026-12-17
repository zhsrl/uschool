import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import "./tile-drag.css";

/**
 * Перетаскивание плитки мышью или пальцем. Цели помечаются data-drop и должны лежать внутри area.
 * Плитке нужны data-tile-drag и переменные --drag-x / --drag-y, а также класс touch-none.
 */
export function useTileDrag<Tile>(area: RefObject<HTMLElement | null>, onDrop: (tile: Tile, drop: string) => void) {
  const [drag, setDrag] = useState<{ tile: Tile; x: number; y: number } | null>(null);
  const moved = useRef(false);
  const listeners = useRef<AbortController | null>(null);
  useEffect(() => () => listeners.current?.abort(), []);

  function grab(event: PointerEvent, tile: Tile) {
    moved.current = false;
    if (event.button !== 0) return;
    const from = { x: event.clientX, y: event.clientY };
    listeners.current?.abort();
    const controller = new AbortController();
    listeners.current = controller;
    const { signal } = controller;
    window.addEventListener(
      "pointermove",
      (e) => {
        const x = e.clientX - from.x;
        const y = e.clientY - from.y;
        // Мелкое дрожание — это нажатие, а не перетаскивание.
        if (!moved.current && Math.hypot(x, y) < 5) return;
        moved.current = true;
        setDrag({ tile, x, y });
      },
      { signal },
    );
    const finish = (e?: globalThis.PointerEvent) => {
      controller.abort();
      setDrag(null);
      if (!e || !moved.current) return;
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-drop]");
      if (target?.dataset.drop !== undefined && area.current?.contains(target)) onDrop(tile, target.dataset.drop);
    };
    window.addEventListener("pointerup", finish, { signal });
    window.addEventListener("pointercancel", () => finish(), { signal });
  }

  return {
    grab,
    dragging: drag?.tile ?? null,
    offset: { x: drag?.x ?? 0, y: drag?.y ?? 0 },
    /** true, если последнее нажатие превратилось в перетаскивание: тогда click нужно пропустить. */
    dragged: () => moved.current,
  };
}

/** Клетки ответа: номер плитки или пусто. */
export type Slots = (number | null)[];

/** Ставит плитку в клетку; занявшая её плитка уходит на прежнее место перемещаемой. */
export function placeTile(slots: Slots, tile: number, to: number | "pool"): Slots {
  const next = [...slots];
  const from = next.indexOf(tile);
  if (from >= 0) next[from] = null;
  if (to === "pool") return next;
  if (from >= 0) next[from] = next[to];
  next[to] = tile;
  return next;
}
