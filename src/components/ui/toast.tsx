"use client";

import { useTranslations } from "next-intl";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";

// @iminovart/ui toast

// Спека: ./toast.component.md. Короткое уведомление о результате действия: остров с тенью внизу экрана.
// Вызов из любого места: toast({ title: "Заказ сохранён" }); <Toaster /> ставится один раз в layout.

export type ToastVariant = "default" | "success" | "error";

export type ToastOptions = {
  /** Что произошло, коротко: «Заказ 1042 удалён». */
  title: string;
  /** Подробность или что делать дальше. Одна строка. */
  description?: string;
  /** default — нейтральное; success — подтверждение важного; error — не получилось. */
  variant?: ToastVariant;
  /** Одна кнопка: «Отменить», «Повторить». Действие должно быть доступно и без уведомления. */
  action?: { label: string; onClick: () => void };
  /** Сколько показывать, мс. По умолчанию 5000, у error и с action — 8000. */
  duration?: number;
  /**
   * card — остров внизу (по умолчанию); island — «динамический остров»: тёмная капсула вверху по центру
   * раскрывается в короткое сообщение. Только для коротких подтверждений без кнопки («Заказ оплачен»).
   */
  appearance?: "card" | "island";
};

type ToastItem = ToastOptions & { id: number; open: boolean };

/** Видно не больше трёх: новое вытесняет самое старое. */
export const TOAST_LIMIT = 3;
const REMOVE_DELAY = 300; // после закрытия: успеть доиграть анимацию исчезновения

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit(next: ToastItem[]) {
  items = next;
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function dismiss(id: number) {
  emit(items.map((t) => (t.id === id ? { ...t, open: false } : t)));
  setTimeout(() => emit(items.filter((t) => t.id !== id)), REMOVE_DELAY);
}

/** Показать уведомление. Возвращает id для toast.dismiss(id). */
export function toast(options: ToastOptions): number {
  const id = nextId++;
  const open = items.filter((t) => t.open);
  for (const old of open.slice(0, Math.max(0, open.length - TOAST_LIMIT + 1))) dismiss(old.id);
  emit([...items, { ...options, id, open: true }]);
  return id;
}
toast.dismiss = dismiss;

const icons: Record<ToastVariant, ReactNode> = {
  default: null,
  success: <CircleCheck />,
  error: <CircleAlert />,
};

const iconChip: Record<ToastVariant, string> = {
  default: "",
  success: "bg-success-subtle text-success",
  error: "bg-error-subtle text-error",
};

function ToastCard({ item, index }: { item: ToastItem; index: number }) {
  const t = useTranslations("Ui");
  const { id, open, title, description, variant = "default", action } = item;
  const duration = item.duration ?? (variant === "error" || action ? 8000 : 5000);
  return (
    <ToastPrimitive.Root
      open={open}
      onOpenChange={(next) => !next && dismiss(id)}
      duration={duration}
      // Ошибку объявляем сразу (assertive), остальное — когда скринридер освободится.
      type={variant === "error" ? "foreground" : "background"}
      // Стопка (#15): новые сверху, старые уходят назад и уменьшаются; при наведении раскрываются.
      style={{ "--toast-index": index }}
      className={cn(
        "toast-stack pointer-events-auto flex w-full items-start gap-150 rounded-300 bg-island p-200 text-text shadow-100",
        "animate-enter data-[state=closed]:animate-exit",
        "data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=cancel]:translate-x-0 data-[swipe=cancel]:transition-transform",
        "data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[swipe=end]:animate-fade-out",
      )}
    >
      {variant !== "default" && (
        <span aria-hidden="true" className={cn("inline-flex size-400 shrink-0 items-center justify-center rounded-full *:size-250", iconChip[variant])}>
          {icons[variant]}
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-050 self-center">
        <ToastPrimitive.Title className="text-label-m text-text">{title}</ToastPrimitive.Title>
        {description && <ToastPrimitive.Description className="text-body-s text-text-muted">{description}</ToastPrimitive.Description>}
        {action && (
          // Под текстом, а не отдельной колонкой: на 375px текст не сжимается в узкую полосу.
          <ToastPrimitive.Action altText={action.label} asChild>
            <Button variant="secondary" size="s" onClick={action.onClick} className="mt-100 self-start">
              {action.label}
            </Button>
          </ToastPrimitive.Action>
        )}
      </div>
      <ToastPrimitive.Close asChild>
        <IconButton label={t("closeNotification")} icon={<X />} size="s" tooltip={false} className="-my-050 shrink-0" />
      </ToastPrimitive.Close>
    </ToastPrimitive.Root>
  );
}

/** «Динамический остров»: капсула primary раскрывается из узкой пилюли (#15). */
function ToastIsland({ item }: { item: ToastItem }) {
  const { id, open, title, variant = "default" } = item;
  return (
    <ToastPrimitive.Root
      open={open}
      onOpenChange={(next) => !next && dismiss(id)}
      duration={item.duration ?? 3000}
      type={variant === "error" ? "foreground" : "background"}
      className={cn(
        "pointer-events-auto mx-auto flex h-600 items-center gap-100 rounded-full bg-primary px-300 text-label-m text-on-primary shadow-100",
        "animate-island-in data-[state=closed]:animate-island-out",
      )}
    >
      {variant !== "default" && (
        <span aria-hidden="true" className={cn("inline-flex size-250 shrink-0 *:size-full", variant === "error" ? "text-error-subtle" : "text-success-subtle")}>
          {icons[variant]}
        </span>
      )}
      <ToastPrimitive.Title>{title}</ToastPrimitive.Title>
    </ToastPrimitive.Root>
  );
}

/** Место для уведомлений: один раз в layout приложения. Внизу справа, на мобилке — внизу на всю ширину. */
export function Toaster() {
  const t = useTranslations("Ui");
  const list = useSyncExternalStore(subscribe, () => items, () => items);
  const cards = list.filter((item) => item.appearance !== "island");
  const islands = list.filter((item) => item.appearance === "island");
  return (
    <>
      <ToastPrimitive.Provider swipeDirection="right" label={t("notifications")}>
        {cards.map((item, i) => (
          // Индекс от новых: 0 — самое свежее, лежит сверху стопки.
          <ToastCard key={item.id} item={item} index={cards.length - 1 - i} />
        ))}
        <ToastPrimitive.Viewport
          label={t("notificationsKey", { hotkey: "{hotkey}" })}
          className="fixed right-0 bottom-0 z-50 grid w-full p-150 outline-none bp-100:w-overlay-200 bp-100:box-content" />
      </ToastPrimitive.Provider>
      <ToastPrimitive.Provider swipeDirection="up" label={t("status")}>
        {islands.map((item) => (
          <ToastIsland key={item.id} item={item} />
        ))}
        {/* Своё имя и своя клавиша: две области с одинаковым именем путают скринридер. */}
        <ToastPrimitive.Viewport
          label={t("statusKey", { hotkey: "{hotkey}" })}
          hotkey={["F7"]}
          className="fixed inset-x-0 top-0 z-50 grid justify-center p-150 outline-none *:col-start-1 *:row-start-1" />
      </ToastPrimitive.Provider>
    </>
  );
}
