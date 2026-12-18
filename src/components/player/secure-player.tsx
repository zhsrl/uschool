"use client";

import { useTranslations } from "next-intl";
import "plyr/dist/plyr.css";
import "./player.css";
import { Play, X } from "lucide-react";
import Image from "next/image";
import type Plyr from "plyr";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { Playback } from "@/lib/types";
import { Watermark } from "./watermark";

type Props = {
  load: () => Promise<Playback | { error: string }>;
  viewer: string;
  title: string;
  poster: string | null;
  /** Только для студентов: где он сейчас в ролике. */
  onProgress?: (progress: { position: number; duration: number }) => Promise<unknown>;
  /** Загрузить видео сразу, без кнопки «Смотреть урок» — для предпросмотра в попапе. */
  autoStart?: boolean;
};

export function SecurePlayer({ load, viewer, title, poster, onProgress, autoStart }: Props) {
  const t = useTranslations("Video");
  const mount = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<Playback>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(Boolean(autoStart));
  // Секунда, с которой открыт родной плеер YouTube на весь экран (телефоны и планшеты); пусто — закрыт.
  const [nativeAt, setNativeAt] = useState<number>();
  const plyr = useRef<Plyr>(undefined);
  // Через ref: новая функция на каждом рендере не должна пересоздавать плеер.
  const report = useRef(onProgress);
  useEffect(() => {
    report.current = onProgress;
  });

  function fetchSource() {
    load()
      .then((result) => {
        if ("error" in result) setError(result.error);
        else setSource(result);
      })
      .catch(() => setError(t("loadFailed")))
      .finally(() => setLoading(false));
  }

  function start() {
    setLoading(true);
    setError(undefined);
    fetchSource();
  }

  useEffect(() => {
    if (autoStart) fetchSource();
    // Только при открытии: новая функция load на каждом рендере не должна запрашивать видео заново.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const host = mount.current;
    if (!source || !host) return;
    let player: Plyr | undefined;
    let cancelled = false;
    let stopIntercept: (() => void) | undefined;

    // Элемент плеера создаём здесь, а не в разметке: ID/ссылка появляются только после запуска.
    let media: HTMLElement;
    if (source.provider === "youtube") {
      media = document.createElement("div");
      media.dataset.plyrProvider = "youtube";
      media.dataset.plyrEmbedId = source.youtubeId;
    } else {
      const video = document.createElement("video");
      video.src = source.url;
      video.playsInline = true;
      video.setAttribute("controlslist", "nodownload noremoteplayback");
      video.setAttribute("disablepictureinpicture", "");
      video.onerror = () => setError(t("playFailed"));
      media = video;
    }
    host.appendChild(media);

    import("plyr").then(({ default: PlyrClass }) => {
      if (cancelled) return;
      const isIos = /iPhone|iPod|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      player = new PlyrClass(media, {
        // без pip и download: в «картинке в картинке» не видно водяного знака
        controls: ["play-large", "play", "progress", "current-time", "mute", "volume", "settings", "fullscreen"],
        iconUrl: "/plyr.svg",
        i18n: {
          play: t("play"), pause: t("pause"), seek: t("seek"), currentTime: t("currentTime"), volume: t("volume"), mute: t("mute"), unmute: t("unmute"), settings: t("settings"), speed: t("speed"), normal: t("normal"), quality: t("quality"),
          enterFullscreen: t("fullscreen"), exitFullscreen: t("exitFullscreen"),
        },
        blankVideo: "",
        ratio: "16:9",
        // полноэкранным делаем весь контейнер вместе с водяным знаком
        // iOS: у <video> включаем нативный полный экран — он закрывает интерфейс Safari и при повороте.
        // У YouTube (iframe) нативного нет — там остаётся режим «на всё окно». Водяной знак в нативном
        // режиме не виден: это ограничение iOS.
        fullscreen: {
          enabled: true,
          // У YouTube на iOS Plyr прячет кнопку, если iosNative включён
          iosNative: isIos && source.provider !== "youtube",
          fallback: isIos ? "force" : true,
          container: "[data-player-stage]",
        },
        youtube: { noCookie: true, rel: 0, modestbranding: 1, disablekb: 1, iv_load_policy: 3, fs: 0, playsinline: 1, showinfo: 0,  },
      });
      // Позицию шлём раз в 15 секунд, на паузе и в конце: чаще незачем.
      let sent = 0;
      const save = (force: boolean) => {
        if (!player?.duration || !player.currentTime) return;
        if (!force && Date.now() - sent < 15_000) return;
        sent = Date.now();
        report.current?.({ position: player.currentTime, duration: player.duration })?.catch(() => {});
      };
      player.on("timeupdate", () => save(false));
      player.on("pause", () => save(true));
      player.on("ended", () => save(true));
      player.on("ready", () => {
        const wrapper = host.querySelector(".plyr__video-wrapper");
        if (wrapper && !wrapper.querySelector("[data-player-shield]")) {
          const shield = document.createElement("div");
          shield.dataset.playerShield = "";
          shield.addEventListener("click", () => player?.togglePlay());
          wrapper.appendChild(shield);
        }
        host.querySelector("iframe")?.setAttribute("tabindex", "-1");
        plyr.current = player;
        // YouTube на телефоне/планшете: кнопка «На весь экран» открывает родной плеер YouTube.
        if (source.provider === "youtube" && window.matchMedia("(pointer: coarse) and (hover: none)").matches) {
          const onClick = (event: Event) => {
            if (!(event.target as Element).closest('[data-plyr="fullscreen"]')) return;
            event.preventDefault();
            event.stopPropagation();
            player?.pause();
            setNativeAt(Math.floor(player?.currentTime ?? 0));
          };
          host.addEventListener("click", onClick, true);
          stopIntercept = () => host.removeEventListener("click", onClick, true);
        }
        Promise.resolve(player?.play()).catch(() => {});
      });
    });

    return () => {
      cancelled = true;
      stopIntercept?.();
      plyr.current = undefined;
      player?.destroy();
      host.replaceChildren();
    };
  }, [source, t, title]);

  if (!source) {
    return (
      <div className="relative flex aspect-16/9 w-full flex-col items-center justify-center gap-150 overflow-hidden rounded-300 bg-sunken p-200">
        {poster ? <Image src={poster} alt="" fill unoptimized className="object-cover" /> : null}
        <div className="relative flex flex-col items-center gap-150">
          <Button iconStart={<Play />} loading={loading} onClick={start} aria-label={t("watchTitle", { title })}>
            {t("watch")}
          </Button>
          {error ? <Alert tone="error" title={error} /> : null}
        </div>
      </div>
    );
  }

  return (
    <div data-player-stage className="overflow-hidden rounded-300">
      <div ref={mount} />
      {/* <Watermark viewer={viewer} /> */}
      {error ? <Alert tone="error" title={error} /> : null}
      {nativeAt !== undefined && source.provider === "youtube"
        ? createPortal(
            <NativeYoutube
              youtubeId={source.youtubeId}
              start={nativeAt}
              title={title}
              closeLabel={t("exitFullscreen")}
              onClose={(position) => {
                setNativeAt(undefined);
                const player = plyr.current;
                if (player) {
                  player.currentTime = position;
                  Promise.resolve(player.play()).catch(() => {});
                }
              }}
            />,
            document.body,
          )
        : null}
    </div>
  );
}

/** Родной плеер YouTube на весь экран: открывается с места, где остановился Plyr, и отдаёт позицию при закрытии. */
function NativeYoutube({ youtubeId, start, title, closeLabel, onClose }: { youtubeId: string; start: number; title: string; closeLabel: string; onClose: (position: number) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const last = useRef(start);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || typeof event.data !== "string") return;
      try {
        const data = JSON.parse(event.data) as { event?: string; info?: { currentTime?: number } };
        if (data.event === "infoDelivery" && typeof data.info?.currentTime === "number") last.current = data.info.currentTime;
      } catch {
        // не наше сообщение
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const params = new URLSearchParams({ start: String(start), autoplay: "1", playsinline: "1", rel: "0", modestbranding: "1", enablejsapi: "1", origin: window.location.origin });
  return (
    <div data-native-youtube className="fixed inset-0 flex h-dvh flex-col bg-sunken">
      <div className="p-100">
        <Button iconStart={<X />} onClick={() => onClose(last.current)}>
          {closeLabel}
        </Button>
      </div>
      {/* Верх iframe (заголовок, «Копировать ссылку», «Поделиться») уходит за границу слоя. */}
      <div className="relative flex-1 overflow-hidden">
        <iframe
          ref={frame}
          data-native-youtube-frame
          title={title}
          src={`https://www.youtube-nocookie.com/embed/${youtubeId}?${params}`}
          allow="autoplay; fullscreen; encrypted-media"
          allowFullScreen
          className="border-0"
          onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*")}
        />
      </div>
    </div>
  );
}
