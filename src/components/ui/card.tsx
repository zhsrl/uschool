"use client";

import { type ComponentProps, createContext, forwardRef, type PointerEvent, useContext } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui card

// Спека: ./card.component.md. Card — остров: bg-island, rounded-400, без обводки и тени.
// Остров в острове запрещён: вложенный блок — CardInset (rounded-300 на canvas).

const InCard = createContext(false);

export type CardProps = ComponentProps<"section"> & {
  /**
   * Наклон в 3D к курсору (#15), до 6°. Только для витрин и промо (подарочная карта, тариф),
   * не для дашборда. При prefers-reduced-motion не наклоняется.
   */
  tilt?: boolean;
};

const MAX_TILT = 6;

function tiltTo(event: PointerEvent<HTMLElement>) {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const el = event.currentTarget;
  const r = el.getBoundingClientRect();
  const x = (event.clientX - r.left) / r.width - 0.5;
  const y = (event.clientY - r.top) / r.height - 0.5;
  el.style.setProperty("--tilt-x", `${x * 2 * MAX_TILT}deg`);
  el.style.setProperty("--tilt-y", `${-y * 2 * MAX_TILT}deg`);
}

function tiltReset(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty("--tilt-x");
  event.currentTarget.style.removeProperty("--tilt-y");
}

/**
 * Остров с контентом. Внутри: CardHeader (CardTitle, CardDescription, CardAction), CardContent, CardFooter.
 * Card внутри Card не рисует второй остров, а в разработке пишет ошибку в консоль: нужен CardInset.
 */
export const Card = forwardRef<HTMLElement, CardProps>(function Card({ tilt = false, className, onPointerMove, onPointerLeave, ...props }: CardProps, ref) {
  const nested = useContext(InCard);
  if (nested && process.env.NODE_ENV !== "production") {
    console.error("Iminovart: Card внутри Card — остров в острове запрещён. Вложенный блок — CardInset.");
  }
  return (
    <InCard.Provider value={true}>
      <section
        data-slot={nested ? undefined : "card"}
        className={cn(
          nested
            ? "flex min-w-0 flex-col gap-200 rounded-300 bg-canvas p-200"
            : "flex min-w-0 flex-col gap-200 rounded-400 bg-island p-200 text-text bp-200:p-300",
          tilt && "tilt",
          className,
        )}
        onPointerMove={(e) => {
          if (tilt) tiltTo(e);
          onPointerMove?.(e);
        }}
        onPointerLeave={(e) => {
          if (tilt) tiltReset(e);
          onPointerLeave?.(e);
        }}
        ref={ref}
        {...props}
      />
    </InCard.Provider>
  );
});

/** Заголовок острова: слева название и описание, справа — CardAction (кнопка, меню, Tabs). */
export const CardHeader = forwardRef<HTMLDivElement, ComponentProps<"div">>(function CardHeader({ className, ...props }: ComponentProps<"div">, ref) {
  // items-center: заголовок встаёт по центру действия справа (Tabs выше строки заголовка).
  return <div className={cn("flex flex-wrap items-center justify-between gap-x-200 gap-y-100", className)} ref={ref} {...props} />;
});

/** Обёртка для CardTitle + CardDescription, когда справа есть CardAction. */
export const CardHeading = forwardRef<HTMLDivElement, ComponentProps<"div">>(function CardHeading({ className, ...props }: ComponentProps<"div">, ref) {
  return <div className={cn("flex min-w-0 flex-col gap-050", className)} ref={ref} {...props} />;
});

export type CardTitleProps = ComponentProps<"h3"> & {
  /** Уровень заголовка в документе. По умолчанию h3: страница — h1, разделы — h2. */
  as?: "h2" | "h3" | "h4";
};

export const CardTitle = forwardRef<HTMLHeadingElement, CardTitleProps>(function CardTitle({ as: Tag = "h3", className, ...props }: CardTitleProps, ref) {
  return <Tag className={cn("text-title-m text-text", className)} ref={ref} {...props} />;
});

export const CardDescription = forwardRef<HTMLParagraphElement, ComponentProps<"p">>(function CardDescription({ className, ...props }: ComponentProps<"p">, ref) {
  return <p className={cn("text-body-s text-text-muted", className)} ref={ref} {...props} />;
});

/** Действие в заголовке справа: IconButton с меню, Button secondary размера s, Tabs. */
export const CardAction = forwardRef<HTMLDivElement, ComponentProps<"div">>(function CardAction({ className, ...props }: ComponentProps<"div">, ref) {
  return <div className={cn("flex shrink-0 items-center gap-100", className)} ref={ref} {...props} />;
});

export const CardContent = forwardRef<HTMLDivElement, ComponentProps<"div">>(function CardContent({ className, ...props }: ComponentProps<"div">, ref) {
  return <div className={cn("flex min-w-0 flex-col gap-200", className)} ref={ref} {...props} />;
});

/** Низ острова: итог, ссылка «Все заказы», кнопки справа. */
export const CardFooter = forwardRef<HTMLDivElement, ComponentProps<"div">>(function CardFooter({ className, ...props }: ComponentProps<"div">, ref) {
  return <div className={cn("flex flex-wrap items-center justify-between gap-100", className)} ref={ref} {...props} />;
});

/** Вложенный блок внутри острова: rounded-300 на canvas (вложенный радиус = внешний − отступ). */
export const CardInset = forwardRef<HTMLDivElement, ComponentProps<"div">>(function CardInset({ className, ...props }: ComponentProps<"div">, ref) {
  return <div className={cn("flex min-w-0 flex-col gap-150 rounded-300 bg-canvas p-200", className)} ref={ref} {...props} />;
});
