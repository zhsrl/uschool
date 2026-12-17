"use client";

import { Slot, Slottable } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { Check } from "lucide-react";
import { type ButtonHTMLAttributes, forwardRef, type ReactElement, type ReactNode } from "react";

import { Spinner } from "@/lib/spinner";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/tooltip";

// @iminovart/ui icon-button

// Спека: ./icon-button.component.md. Варианты, размеры и состояния — как у Button, но квадрат.

export const iconButtonVariants = cva(
  [
    "relative inline-flex shrink-0 cursor-pointer items-center justify-center select-none",
    "transition duration-200 ease-100 active:scale-98 active:duration-100",
    "disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
  ],
  {
    variants: {
      variant: {
        ghost: "text-text not-disabled:hover:bg-text/8 aria-pressed:bg-sunken",
        // Слой состояния 8% цвета текста поверх фона (как у Button secondary).
        secondary:
          "bg-sunken text-text not-disabled:hover:bg-linear-to-r not-disabled:hover:from-text/8 not-disabled:hover:to-text/8",
        primary: "bg-primary text-on-primary not-disabled:hover:bg-primary-hover",
      },
      size: {
        // На мобилке (до bp-200) S отрисовывается как M.
        s: "size-500 rounded-200 bp-200:size-400 bp-200:rounded-100",
        m: "size-500 rounded-200",
        l: "size-550 rounded-200",
      },
    },
    compoundVariants: [
      // Нажатый переключатель: фон sunken + слой состояния 8%.
      {
        variant: ["ghost", "secondary"],
        className: "aria-pressed:bg-linear-to-r aria-pressed:from-text/8 aria-pressed:to-text/8",
      },
      // Зона нажатия 44px+ на мобилке: невидимое расширение во все стороны.
      { size: ["s", "m"], className: "after:absolute after:-inset-050 bp-200:after:hidden" },
    ],
    defaultVariants: { variant: "ghost", size: "m" },
  },
);

const iconSlotVariants = cva("inline-flex shrink-0 *:size-full", {
  variants: { size: { s: "size-250 bp-200:size-200", m: "size-250", l: "size-250" } },
});

/** asChild — ссылка: у неё нет disabled и loading; ссылку передают единственным ребёнком. */
type ElementProps =
  | { asChild?: false; loading?: boolean; disabled?: boolean; children?: never }
  | { asChild: true; loading?: never; disabled?: never; children: ReactElement };

type NativeProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled" | "children" | "aria-label">;

export type IconButtonProps = NativeProps &
  ElementProps & {
    /** Подпись: aria-label кнопки и текст подсказки. Действие и объект: «Удалить заказ 1042». */
    label: string;
    /** Одна иконка; декоративная, смысл несёт label. */
    icon: ReactNode;
    /** ghost — почти всегда; secondary — нужна видимая граница; primary — редко. Варианта accent нет. */
    variant?: "ghost" | "secondary" | "primary";
    size?: "s" | "m" | "l";
    /**
     * Действие выполнено («Скопировано»): иконка плавно сменяется галочкой. Сбрасывает приложение (~1.5 с).
     */
    success?: boolean;
    /**
     * Иконка нажатого состояния для кнопки-переключателя (aria-pressed): контурное сердце → залитое.
     * Смена — с коротким увеличением (animate-bump).
     */
    pressedIcon?: ReactNode;
    /** Подсказка с label при наведении и фокусе. false — только если label уже виден рядом текстом. */
    tooltip?: boolean;
  };

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(props: IconButtonProps, ref) {
  const {
    label,
    icon,
    variant = "ghost",
    size = "m",
    asChild = false,
    tooltip = true,
    success = false,
    pressedIcon,
    loading = false,
    disabled = false,
    className,
    children,
    type,
    ...rest
  } = props;

  const classes = cn(iconButtonVariants({ variant, size }), className);
  const pressed = rest["aria-pressed"] === true || rest["aria-pressed"] === "true";
  const shown = pressed && pressedIcon ? pressedIcon : icon;
  // Иконка и галочка лежат друг на друге: смена — opacity + масштаб, без рывка раскладки.
  const swap = "col-start-1 row-start-1 inline-flex *:size-full transition duration-200 ease-100";
  const glyph = (
    <span aria-hidden="true" className={cn(iconSlotVariants({ size }), "grid")}>
      {loading ? (
        <Spinner />
      ) : (
        <>
          <span
            key={pressed && pressedIcon ? "pressed" : "idle"}
            aria-hidden="true"
            className={cn(swap, success && "scale-50 opacity-0", pressed && pressedIcon && "animate-bump")}
          >
            {shown}
          </span>
          <span aria-hidden="true" className={cn(swap, "text-accent-text", !success && "scale-50 opacity-0")}>
            <Check />
          </span>
        </>
      )}
    </span>
  );

  const withTooltip = (element: ReactElement) => (tooltip ? <Tooltip content={label}>{element}</Tooltip> : element);

  if (asChild) {
    return withTooltip(
      // Ссылка приходит без содержимого (<a href="/" />): иконка встаёт внутрь неё.
      <Slot className={classes} aria-label={label} ref={ref} {...rest}>
        {glyph}
        <Slottable>{children}</Slottable>
      </Slot>,
    );
  }

  return withTooltip(
    <button
      type={type ?? "button"}
      className={classes}
      aria-label={label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      ref={ref}
      {...rest}
    >
      {glyph}
    </button>,
  );
});
