import { useTranslations } from "next-intl";
import { Slot, Slottable } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { ArrowRight, ChevronRight } from "lucide-react";
import { type ButtonHTMLAttributes, forwardRef, type ReactNode } from "react";

import { DrawnCheck, Spinner } from "@/lib/spinner";
import { cn } from "@/lib/utils";

// @iminovart/ui button

// Спека: ./button.component.md. Классы — только токены темы (линтер не пропустит другие).

export const buttonVariants = cva(
  [
    "relative inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap select-none",
    "transition duration-200 ease-100 active:scale-98 active:duration-100",
    "disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
  ],
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary not-disabled:hover:bg-primary-hover",
        accent: "bg-accent text-on-accent not-disabled:hover:bg-accent-hover",
        // Слой состояния: 8% цвета текста поверх фона (в тёмной теме — светлее, в светлой — темнее).
        secondary:
          "bg-sunken text-text not-disabled:hover:bg-linear-to-r not-disabled:hover:from-text/8 not-disabled:hover:to-text/8",
        ghost: "text-text not-disabled:hover:bg-text/8",
      },
      size: {
        // На мобилке (до bp-200) S отрисовывается как M.
        s: "h-500 gap-100 rounded-200 px-200 text-label-m bp-200:h-400 bp-200:gap-050 bp-200:rounded-100 bp-200:px-150",
        m: "h-500 gap-100 rounded-200 px-200 text-label-m",
        l: "h-550 gap-100 rounded-200 px-250 text-label-l font-600",
      },
    },
    compoundVariants: [
      // Зона нажатия 44px+ на мобилке: невидимое расширение вверх и вниз.
      {
        size: ["s", "m"],
        className: "after:absolute after:inset-x-0 after:-inset-y-050 bp-200:after:hidden",
      },
    ],
    defaultVariants: { variant: "primary", size: "m" },
  },
);

const gapBySize = { s: "gap-100 bp-200:gap-050", m: "gap-100", l: "gap-100" } as const;

const iconSlotVariants = cva("inline-flex shrink-0 *:size-full", {
  variants: {
    size: { s: "size-250 bp-200:size-200", m: "size-250", l: "size-250" },
  },
});

/** accent — только размер L: текст на акценте держит контраст от 15px / 600. */
type VariantProps =
  | { variant?: "primary" | "secondary" | "ghost"; size?: "s" | "m" | "l" }
  | { variant: "accent"; size?: "l" };

/** Иконка слева — действие, справа — только стрелка или шеврон перехода. Обе сразу нельзя. */
type IconProps =
  | { iconStart?: ReactNode; iconEnd?: never }
  | { iconStart?: never; iconEnd?: "arrow" | "chevron" };

/** asChild — переход ссылкой: у ссылки нет disabled, loading и success. */
type ElementProps =
  | {
      asChild?: false;
      loading?: boolean;
      /** Действие выполнено: галочка прорисовывается, подпись меняется на successLabel. Сбрасывает приложение (~1.5 с). */
      success?: boolean;
      /** Подпись успеха: «Сохранено», «Отправлено». По умолчанию «Готово». */
      successLabel?: string;
      disabled?: boolean;
    }
  | { asChild: true; loading?: never; success?: never; successLabel?: never; disabled?: never };

type NativeProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled" | "children">;

export type ButtonProps = NativeProps &
  VariantProps &
  IconProps &
  ElementProps & {
    children: ReactNode;
    /** Блик при наведении: светлая полоса один раз проходит по кнопке. Только для одной главной кнопки на экране. */
    shine?: boolean;
  };

const END_ICONS = { arrow: ArrowRight, chevron: ChevronRight } as const;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(props: ButtonProps, ref) {
  const t = useTranslations("Ui");
  const {
    variant = "primary",
    size: sizeProp,
    iconStart,
    iconEnd,
    asChild = false,
    loading = false,
    success = false,
    successLabel: successText,
    shine = false,
    disabled = false,
    className,
    children,
    type,
    ...rest
  } = props;
  const successLabel = successText ?? t("done");
  const size = variant === "accent" ? "l" : (sizeProp ?? "m");

  const start = iconStart ? (
    <span aria-hidden="true" className={iconSlotVariants({ size })}>
      {iconStart}
    </span>
  ) : null;
  const EndIcon = iconEnd ? END_ICONS[iconEnd] : null;
  const end = EndIcon ? (
    <span aria-hidden="true" className={iconSlotVariants({ size })}>
      <EndIcon />
    </span>
  ) : null;

  const classes = cn(buttonVariants({ variant, size }), shine && "shine hover:before:animate-shine", className);
  // Кнопка с состоянием успеха заранее держит ширину под более длинную подпись: «Сохранить» → «✓ Сохранено».
  const reserveSuccess = "success" in props;
  const busy = loading || success;

  if (asChild) {
    return (
      <Slot className={classes} data-slot="button" ref={ref} {...rest}>
        {start}
        <Slottable>{children}</Slottable>
        {end}
      </Slot>
    );
  }

  return (
    <button
      type={type ?? "button"}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-loading={loading || undefined}
      data-success={success || undefined}
      data-slot="button"
      ref={ref}
      {...rest}
    >
      {/* В loading и success содержимое прячется, но держит ширину: раскладка вокруг не прыгает. */}
      <span className="grid *:col-start-1 *:row-start-1">
        <span className={cn("inline-flex items-center justify-center", gapBySize[size], busy && "invisible")}>
          {start}
          {children}
          {end}
        </span>
        {reserveSuccess ? (
          <span aria-hidden="true" className={cn("invisible inline-flex items-center justify-center", gapBySize[size])}>
            <span className={iconSlotVariants({ size })} />
            {successLabel}
          </span>
        ) : null}
      </span>
      {loading ? (
        // Спиннер отличает загрузку от недоступной кнопки; текст — для скринридера: на виду он не влезал в короткие кнопки.
        <span className="absolute inset-0 flex items-center justify-center">
          <span aria-hidden="true" className={iconSlotVariants({ size })}>
            <Spinner />
          </span>
          <span className="sr-only">{t("loading")}</span>
        </span>
      ) : success ? (
        // Успех: галочка прорисовывается, подпись объявляется скринридеру (role=status).
        <span role="status" className={cn("absolute inset-0 flex animate-enter items-center justify-center", gapBySize[size])}>
          <span aria-hidden="true" className={iconSlotVariants({ size })}>
            <DrawnCheck />
          </span>
          {successLabel}
        </span>
      ) : null}
    </button>
  );
});
