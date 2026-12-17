"use client";

import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";

import { mergeRefs } from "@/lib/merge-refs";
import { cn } from "@/lib/utils";
import "./use-sliding-indicator";

// @iminovart/ui auto-height

export type AutoHeightProps = {
  /** Классы внешнего блока (остров: фон, радиус, отступы). Его высота плавно следует за содержимым. */
  className?: string;
  /** Классы внутреннего блока с содержимым (раскладка: flex, gap). */
  innerClassName?: string;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

/**
 * Высота плавно меняется вслед за содержимым (#15): шаги в Sheet и Dialog, раскрытие блоков.
 * Меряем внутренний блок (ResizeObserver) и отдаём высоту внешнему через --auto-height;
 * утилита auto-height анимирует её за 300ms. До первого замера — обычная авто-высота.
 */
export function AutoHeight({ className, innerClassName, children, ref }: AutoHeightProps) {
  const outer = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<string | undefined>(undefined);

  useLayoutEffect(() => {
    const box = outer.current;
    const content = inner.current;
    if (!box || !content || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const cs = getComputedStyle(box);
      const padding = Number.parseFloat(cs.paddingTop) + Number.parseFloat(cs.paddingBottom);
      setHeight(`${content.offsetHeight + padding}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={mergeRefs(outer, ref)} style={{ "--auto-height": height }} className={cn("auto-height", className)}>
      <div ref={inner} className={innerClassName}>
        {children}
      </div>
    </div>
  );
}
