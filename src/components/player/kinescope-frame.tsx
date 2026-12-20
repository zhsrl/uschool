"use client";

import * as loader from "@kinescope/player-iframe-api-loader";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Progress = { position: number; duration: number };

let counter = 0;

/**
 * Плеер Kinescope в iframe. Интерфейс, полный экран и качество — у самого плеера;
 * мы только запускаем его и передаём прогресс просмотра.
 */
export function KinescopeFrame({
  embedUrl,
  onProgress,
  onError,
}: {
  embedUrl: string;
  onProgress?: (progress: Progress) => Promise<unknown>;
  onError: (message: string) => void;
}) {
  const t = useTranslations("Video");
  const host = useRef<HTMLDivElement>(null);
  // Android и компьютер: полный экран делаем сами, плеер лишь сообщает о нажатии своей кнопки (actionOverrides),
  // а страница разворачивает контейнер. iPhone и iPad: ничего не перехватываем, плеер сам открывает
  // нативный полноэкранный плеер iOS (fullscreenFallback: "video").
  const [full, setFull] = useState(false);
  const toggle = useRef<() => void>(() => {});
  // Через ref: новая функция на каждом рендере не должна пересоздавать плеер.
  const report = useRef(onProgress);
  const fail = useRef(onError);
  useEffect(() => {
    report.current = onProgress;
    fail.current = onError;
  });

  // Входим в полный экран: на Android и компьютере — настоящий (прячет интерфейс браузера), везде — ещё и
  // растянутый на окно контейнер. На iPhone настоящего полного экрана для iframe нет, остаётся «на всё окно».
  useEffect(() => {
    toggle.current = () => setFull((value) => !value);
  }, []);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    if (full) {
      document.body.style.overflow = "hidden";
      if (!document.fullscreenElement) {
        void element.requestFullscreen?.().then(() => (screen.orientation as { lock?: (type: string) => Promise<void> }).lock?.("landscape")).catch(() => {});
      }
    } else {
      document.body.style.overflow = "";
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      screen.orientation?.unlock?.();
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [full]);
  // Выход из родного полного экрана системной кнопкой «назад» или Esc.
  useEffect(() => {
    const sync = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let cancelled = false;
    let destroy: (() => Promise<unknown>) | undefined;
    const ios = /iPhone|iPod|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    // Элемент создаём сами: Kinescope заменяет его на iframe, а при destroy убирает из DOM.
    const id = `kinescope-player-${(counter += 1)}`;
    const slot = document.createElement("div");
    slot.id = id;
    container.appendChild(slot);


    loader
      .load()
      .then((factory) =>
        factory.create(id, {
          url: embedUrl,
          size: { width: "100%", height: "100%" },
          behavior: { autoPlay: true, playsInline: true, localStorage: false, fullscreenFallback: "video" },
          ...(ios ? {} : { settings: { actionOverrides: { fullscreen: "event" as const } } }),
        }),
      )
      .then((player) => {
        if (cancelled) {
          void player.destroy();
          return;
        }
        destroy = () => player.destroy();
        // Позицию шлём раз в 15 секунд, на паузе и в конце: чаще незачем.
        let sent = 0;
        let duration = 0;
        let time = 0;
        const save = (force: boolean) => {
          if (!duration || !time) return;
          if (!force && Date.now() - sent < 15_000) return;
          sent = Date.now();
          report.current?.({ position: time, duration })?.catch(() => {});
        };
        player.on(player.Events.Loaded, (event) => {
          duration = event.data.duration || duration;
        });
        player.on(player.Events.DurationChange, (event) => {
          duration = event.data.duration || duration;
        });
        player.on(player.Events.TimeUpdate, (event) => {
          time = event.data.currentTime;
          save(false);
        });
        player.on(player.Events.FullscreenActionPerformed, () => toggle.current());
        player.on(player.Events.Pause, () => save(true));
        player.on(player.Events.Ended, () => save(true));
        player.on(player.Events.Error, () => fail.current(t("playFailed")));
      })
      .catch(() => {
        if (!cancelled) fail.current(t("loadFailed"));
      });

    return () => {
      cancelled = true;
      void destroy?.();
      container.replaceChildren();
    };
  }, [embedUrl, t]);

  return (
    // Внешний блок держит место в странице, пока внутренний развёрнут на окно.
    <div className="aspect-16/9 w-full">
      <div ref={host} className={full ? "fixed inset-0 z-50 h-dvh w-screen bg-sunken [&_iframe]:size-full" : "size-full bg-sunken [&_iframe]:size-full"} />
      {full ? (
        <div className="fixed top-100 left-100 z-50">
          <Button size="s" variant="secondary" iconStart={<X />} onClick={() => setFull(false)}>
            {t("exitFullscreen")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
