"use client";

import { useTranslations } from "next-intl";
import { GripVertical } from "lucide-react";
import { useEffect, useOptimistic, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/types";
import "./sortable.css";

type Box = { top: number; height: number };
type Drag = { from: number; to: number; dy: number; boxes: Box[] };

function moved(ids: string[], from: number, to: number) {
  const next = [...ids];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Куда встанет элемент: соседа обходим, когда ведущий край перетаскиваемого прошёл его середину. */
function target(boxes: Box[], from: number, dy: number) {
  const top = boxes[from].top + dy;
  const bottom = top + boxes[from].height;
  let to = from;
  boxes.forEach((box, i) => {
    const middle = box.top + box.height / 2;
    if (i > from && bottom > middle) to = Math.max(to, i);
    if (i < from && top < middle) to = Math.min(to, i);
  });
  return to;
}

/** Насколько сдвинуть соседа, чтобы освободить место. */
function shift({ from, to, boxes }: Drag, i: number) {
  const gap = boxes.length > 1 ? boxes[1].top - boxes[0].top - boxes[0].height : 0;
  const step = boxes[from].height + gap;
  if (i > from && i <= to) return -step;
  if (i < from && i >= to) return step;
  return 0;
}

/**
 * Вертикальный список, порядок в котором меняют перетаскиванием за ручку или стрелками на ней.
 * Во время перетаскивания DOM не трогаем — только сдвигаем; порядок меняется, когда элемент отпустили.
 */
export function useSortable(ids: string[], reorder: (ids: string[]) => Promise<ActionResult>) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [order, setOrder] = useOptimistic(ids);
  const [, start] = useTransition();
  const nodes = useRef(new Map<string, HTMLElement>());
  const listeners = useRef<AbortController | null>(null);
  useEffect(() => () => listeners.current?.abort(), []);

  function save(next: string[]) {
    start(async () => {
      setOrder(next);
      const result = await reorder(next);
      if (result?.error) toast({ title: result.error, variant: "error" });
    });
  }

  function grab(event: PointerEvent<HTMLButtonElement>, from: number) {
    if (event.button !== 0 || order.length < 2) return;
    event.preventDefault();
    const boxes = order.map((id) => {
      const rect = nodes.current.get(id)!.getBoundingClientRect();
      return { top: rect.top + window.scrollY, height: rect.height };
    });
    const startY = event.pageY;
    let current: Drag = { from, to: from, dy: 0, boxes };
    setDrag(current);

    listeners.current?.abort();
    const controller = new AbortController();
    listeners.current = controller;
    const { signal } = controller;
    const finish = (commit: boolean) => {
      controller.abort();
      setDrag(null);
      if (commit && current.to !== current.from) save(moved(order, current.from, current.to));
    };
    window.addEventListener(
      "pointermove",
      (e) => {
        // У края окна подкручиваем страницу, чтобы дотянуться до дальних элементов.
        if (e.clientY < 64) window.scrollBy(0, -12);
        else if (e.clientY > window.innerHeight - 64) window.scrollBy(0, 12);
        const dy = e.clientY + window.scrollY - startY;
        current = { ...current, dy, to: target(boxes, from, dy) };
        setDrag(current);
      },
      { signal },
    );
    window.addEventListener("pointerup", () => finish(true), { signal });
    window.addEventListener("pointercancel", () => finish(false), { signal });
    window.addEventListener("keydown", (e) => e.key === "Escape" && finish(false), { signal });
  }

  function nudge(event: KeyboardEvent<HTMLButtonElement>, from: number) {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!step) return;
    event.preventDefault();
    const to = from + step;
    if (to < 0 || to >= order.length) return;
    const handle = event.currentTarget;
    save(moved(order, from, to));
    // При перестановке узла фокус теряется — возвращаем его на ручку.
    requestAnimationFrame(() => handle.focus());
  }

  function register(id: string) {
    return (node: HTMLElement | null) => {
      if (node) nodes.current.set(id, node);
      return () => void nodes.current.delete(id);
    };
  }

  /** Сдвиг и вид элемента на позиции i. */
  function place(i: number) {
    const dragged = drag?.from === i;
    const offset = drag ? (dragged ? drag.dy : shift(drag, i)) : 0;
    return {
      offset,
      className: dragged ? "relative z-10 shadow-100" : drag ? "transition duration-200 ease-100" : "",
    };
  }

  return { order, register, place, grab, nudge };
}

export function DragHandle({
  name,
  disabled,
  onPointerDown,
  onKeyDown,
}: {
  name: string;
  disabled: boolean;
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const t = useTranslations("Manage");
  return (
    <IconButton
      label={t("move", { name })}
      icon={<GripVertical />}
      size="s"
      tooltip={false}
      disabled={disabled}
      className="touch-none cursor-grab text-text-muted active:cursor-grabbing"
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
    />
  );
}
