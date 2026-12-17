import type { ReactNode } from "react";
import "./dialog-scroll.css";

/** Прокручиваемое тело диалога: заголовок и крестик остаются на месте. */
export function DialogScroll({ children }: { children: ReactNode }) {
  // -m-100 p-100 — чтобы прокрутка не обрезала кольцо фокуса;
  // relative — чтобы скрытый input свитча не растягивал саму панель.
  return (
    <div data-dialog-scroll className="relative -m-100 p-100">
      {children}
    </div>
  );
}
