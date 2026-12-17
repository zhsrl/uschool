"use client";

import { useEffect, type ReactNode } from "react";

/**
 * Барьер для обычного пользователя: контекстное меню и горячие клавиши DevTools/сохранения.
 * Это не защита: DevTools открываются из меню браузера. Настоящая защита — RLS и водяной знак.
 */
export function LessonGuard({ children }: { children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const devtools =
        event.key === "F12" ||
        (mod && (event.shiftKey || event.altKey) && ["KeyI", "KeyJ", "KeyC", "KeyK"].includes(event.code)) ||
        (mod && ["KeyU", "KeyS"].includes(event.code));
      if (devtools) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <div className="flex flex-col gap-150" onContextMenu={(event) => event.preventDefault()}>
      {children}
    </div>
  );
}
