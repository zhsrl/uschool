import { CircleAlert, Inbox } from "lucide-react";
import { type ComponentProps, forwardRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

// @iminovart/ui empty-state

// Спека: ./empty-state.component.md. Пусто или ошибка внутри острова: иконка в круге, заголовок,
// пояснение, одно действие. Сам не остров — лежит в Card, Table, на месте графика.

export type EmptyStateProps = Omit<ComponentProps<"div">, "title" | "children"> & {
  /** Что случилось, коротко: «Заказов пока нет», «Ничего не нашли». */
  title: string;
  /** Что сделать дальше: «Измените фильтры или сбросьте поиск». */
  description?: ReactNode;
  /** empty — данных нет; error — не загрузилось (иконка error, role=alert). */
  tone?: "empty" | "error";
  /** Своя иконка lucide вместо стандартной. Декоративная. */
  icon?: ReactNode;
  /** Одно действие: Button secondary («Сбросить фильтры», «Повторить») или primary, если это главное на экране. */
  action?: ReactNode;
  /** s — в строке таблицы и на месте графика; m — пустой экран или остров целиком. */
  size?: "s" | "m";
};

export const EmptyState = forwardRef<HTMLDivElement, EmptyStateProps>(function EmptyState({
  title,
  description,
  tone = "empty",
  icon,
  action,
  size = "m",
  className,
  ...props
}: EmptyStateProps, ref) {
  const Icon = tone === "error" ? CircleAlert : Inbox;
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      data-tone={tone}
      className={cn(
        "flex flex-col items-center text-center",
        size === "m" ? "gap-200 px-200 py-600" : "gap-150 px-200 py-400",
        className,
      )}
      ref={ref}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full *:size-250",
          size === "m" ? "size-600" : "size-500",
          tone === "error" ? "bg-error-subtle text-error" : "bg-canvas text-text-muted",
        )}
      >
        {icon ?? <Icon />}
      </span>
      <div className="flex max-w-overlay-300 flex-col gap-050">
        <p className={cn("text-text", size === "m" ? "text-title-m" : "text-title-s")}>{title}</p>
        {description && <p className="text-body-s text-text-muted">{description}</p>}
      </div>
      {action && <div className="flex flex-wrap justify-center gap-100">{action}</div>}
    </div>
  );
});
