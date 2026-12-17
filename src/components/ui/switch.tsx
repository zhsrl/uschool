"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactNode, useId, useState } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui switch

// Спека: ./switch.component.md. Включённый — primary, а не accent: как у Checkbox.

/** Подпись обязательна: видимая label или aria-label, если подпись — заголовок строки рядом. */
type LabelProps =
  | { label: ReactNode; "aria-label"?: never }
  | { label?: never; "aria-label": string };

type RootProps = Omit<ComponentProps<typeof SwitchPrimitive.Root>, "children" | "asChild" | "aria-label">;

export type SwitchProps = RootProps &
  LabelProps & {
    /** Пояснение под подписью: что именно изменится. */
    description?: ReactNode;
    /** Вспышка при включении: зелёное кольцо один раз расходится от свитча. Для важных включений, не везде. */
    halo?: boolean;
  };

export const Switch = forwardRef<ComponentRef<typeof SwitchPrimitive.Root>, SwitchProps>(function Switch(props: SwitchProps, ref) {
  const { label, description, checked, defaultChecked = false, onCheckedChange, halo = false, className, id: idProp, ...rest } = props;
  const [flash, setFlash] = useState(false);
  const autoId = useId();
  const id = idProp ?? autoId;
  const descriptionId = description ? `${id}-description` : undefined;
  const [own, setOwn] = useState(defaultChecked);
  const on = checked ?? own;

  const track = (
    <SwitchPrimitive.Root
      id={id}
      checked={on}
      onCheckedChange={(next) => {
        setOwn(next);
        if (halo && next) setFlash(true);
        onCheckedChange?.(next);
      }}
      onAnimationEnd={() => setFlash(false)}
      aria-describedby={descriptionId}
      className={cn(
        "group/switch inline-flex h-300 w-500 shrink-0 cursor-pointer items-center rounded-full p-050 transition duration-200 ease-100",
        flash && "animate-halo",
        "disabled:cursor-not-allowed",
        on
          ? "bg-primary not-disabled:group-hover:bg-primary-hover"
          : "bg-sunken inset-ring inset-ring-text-subtle not-disabled:group-hover:bg-linear-to-r not-disabled:group-hover:from-text/8 not-disabled:group-hover:to-text/8",
      )}
      ref={ref}
      {...rest}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "block size-200 rounded-full transition duration-200 ease-100",
          // Выключен — серый кружок в цвет обводки: bg-island в тёмной теме темнее дорожки и пропадает.
          on ? "translate-x-200 bg-island" : "translate-x-0 bg-text-subtle",
        )}
      />
    </SwitchPrimitive.Root>
  );

  return (
    // Вся строка — зона нажатия; на мобилке не ниже 44px. Подпись слева, свитч прижат вправо.
    <div className={cn("group flex min-h-550 items-center bp-200:min-h-0", "has-disabled:opacity-40", className)}>
      {label !== undefined ? (
        <div className="flex w-full items-start justify-between gap-200">
          <div className="flex min-w-0 flex-col">
            <label htmlFor={id} className="cursor-pointer text-body-m text-text group-has-disabled:cursor-not-allowed">
              {label}
            </label>
            {description ? (
              <p id={descriptionId} className="text-body-s text-text-muted">
                {description}
              </p>
            ) : null}
          </div>
          {/* Невидимый символ задаёт высоту строки текста: дорожка встаёт по центру первой строки подписи. */}
          <span className="flex items-center text-body-m">
            {"​"}
            {track}
          </span>
        </div>
      ) : (
        track
      )}
    </div>
  );
});
