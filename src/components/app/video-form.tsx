"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Play, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as tus from "tus-js-client";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { ConfirmButton } from "@/components/app/admin-controls";
import { SecurePlayer } from "@/components/player/secure-player";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FileUpload, type FileRejection } from "@/components/ui/file-upload";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { ActionResult, KinescopeStatus, Playback, VideoProvider } from "@/lib/types";

/** Предел размера файла; ту же границу проверяет сервер. */
const MAX_SIZE = 2 * 1024 * 1024 * 1024;
const POLL_MS = 6000;
const STATUS_TONE: Record<KinescopeStatus, BadgeTone> = { uploading: "info", processing: "info", ready: "success", error: "error" };

type Source = "youtube" | "upload";

export function VideoForm({
  provider,
  url,
  status,
  uploadReady,
  settingsHref,
  saveLink,
  startUpload,
  refresh,
  remove,
  preview,
}: {
  provider: VideoProvider | null;
  url: string | null;
  /** Статус видео Kinescope; null, если у урока другое видео или его нет. */
  status: KinescopeStatus | null;
  /** Kinescope подключён: можно загружать файлы. */
  uploadReady: boolean;
  /** null — настройки школы сотруднику закрыты. */
  settingsHref: string | null;
  saveLink: (form: FormData) => Promise<ActionResult>;
  startUpload: (file: { name: string; size: number; type: string }) => Promise<{ error: string } | { endpoint: string }>;
  refresh: () => Promise<{ error: string } | { status: KinescopeStatus }>;
  remove: () => Promise<ActionResult>;
  preview: { load: () => Promise<Playback | { error: string }>; viewer: string; title: string; poster: string | null };
}) {
  const t = useTranslations("Media");
  const router = useRouter();
  const [source, setSource] = useState<Source>(provider === "kinescope" ? "upload" : "youtube");
  const [current, setCurrent] = useState(status);
  const [progress, setProgress] = useState<number>();
  const [file, setFile] = useState<File>();
  const [error, setError] = useState<string>();
  const upload = useRef<tus.Upload>(undefined);
  const uploading = progress !== undefined;

  // Статус пришёл с сервера (после router.refresh): он главнее локального.
  const [seen, setSeen] = useState(status);
  if (status !== seen) {
    setSeen(status);
    setCurrent(status);
  }

  // Пока видео обрабатывается, сверяем статус сами: вебхук может не дойти.
  const busy = provider === "kinescope" && !uploading && (current === "uploading" || current === "processing");
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(async () => {
      const result = await refresh();
      if ("error" in result) return;
      setCurrent(result.status);
      if (result.status === "ready" || result.status === "error") router.refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [busy, refresh, router]);

  // Закрытая страница прерывала бы загрузку молча.
  useEffect(() => {
    if (!uploading) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploading]);

  useEffect(() => () => void upload.current?.abort(), []);

  async function begin(selected: File[]) {
    const chosen = selected[0];
    if (!chosen) return;
    setError(undefined);
    setFile(chosen);
    setProgress(0);
    const session = await startUpload({ name: chosen.name, size: chosen.size, type: chosen.type });
    if ("error" in session) {
      setProgress(undefined);
      setFile(undefined);
      return setError(session.error);
    }
    const job = new tus.Upload(chosen, {
      uploadUrl: session.endpoint,
      chunkSize: 8 * 1024 * 1024,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      storeFingerprintForResuming: false,
      metadata: { filename: chosen.name, filetype: chosen.type },
      onProgress: (sent, total) => setProgress(Math.floor((sent / total) * 100)),
      onError: (cause) => {
        console.error("Kinescope: загрузка не удалась", cause);
        setProgress(undefined);
        setFile(undefined);
        setCurrent("error");
        setError(t("uploadVideoFailed"));
      },
      onSuccess: async () => {
        setProgress(undefined);
        setFile(undefined);
        setCurrent("processing");
        await refresh();
        router.refresh();
      },
    });
    upload.current = job;
    job.start();
  }

  const hasKinescope = provider === "kinescope";
  const other = hasKinescope && source === "youtube";
  const canPreview = provider === "youtube" || (hasKinescope && current === "ready");

  return (
    <div className="flex flex-col gap-200">
      <div role="group" aria-label={t("source")} className="flex flex-wrap gap-100">
        {(["youtube", "upload"] as const).map((value) => (
          <Button key={value} type="button" size="s" variant={source === value ? "primary" : "secondary"} aria-pressed={source === value} onClick={() => setSource(value)}>
            {t(value === "youtube" ? "sourceYoutube" : "sourceUpload")}
          </Button>
        ))}
      </div>

      {source === "youtube" ? (
        <>
          <Alert tone="warning" title={t("youtubeTitle")}>
            <ul className="list-disc pl-250">
              {(["youtubeAccess", "youtubeEmbed", "youtubeLink"] as const).map((key) => (
                <li key={key}>{t.rich(key, { strong: (chunks) => <strong>{chunks}</strong> })}</li>
              ))}
            </ul>
          </Alert>
          {other ? <Alert title={t("otherSource")} /> : null}
          <ActionForm action={saveLink}>
            <FormField label={t("videoLink")} hint={other ? undefined : t("videoHint")}>
              <Input name="url" type="url" defaultValue={provider === "youtube" ? (url ?? "") : ""} required={other} />
            </FormField>
            <SubmitButton variant="secondary">{t("saveVideo")}</SubmitButton>
          </ActionForm>
        </>
      ) : !uploadReady ? (
        <Alert tone="warning" title={t("notConnected")}>
          {settingsHref ? (
            <Link href={settingsHref} className="underline">
              {t("openSettings")}
            </Link>
          ) : null}
        </Alert>
      ) : (
        <div className="flex flex-col gap-150">
          {provider === "youtube" ? <Alert title={t("replaceYoutube")} /> : null}
          {hasKinescope && current ? (
            <div className="flex flex-wrap items-center gap-100">
              <Badge tone={STATUS_TONE[current]}>{t(`status_${current}`)}</Badge>
              {current === "processing" || current === "uploading" ? <span className="text-body-s text-text-muted">{t("statusWait")}</span> : null}
            </div>
          ) : null}
          {current === "error" && !error ? <Alert tone="error" title={t("statusErrorText")} /> : null}
          <FileUpload
            label={hasKinescope ? t("replaceFile") : t("pickFile")}
            hint={uploading ? t("uploadingVideo", { percent: progress ?? 0 }) : t("hintVideo")}
            accept="video/*"
            maxSize={MAX_SIZE}
            value={file ? [file] : []}
            disabled={uploading}
            onValueChange={begin}
            onReject={(rejections: FileRejection[]) => setError(rejections[0]?.reason === "size" ? t("tooBigVideo") : t("notVideo"))}
            getStatus={() => (uploading ? { state: "uploading", progress } : undefined)}
          />
          {error ? <Alert tone="error" title={error} /> : null}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-100">
        {canPreview ? (
          // Показывает сохранённое видео, а не то, что сейчас набрано в поле.
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary" iconStart={<Play />}>{t("previewVideo")}</Button>
            </DialogTrigger>
            <DialogContent size="l" aria-describedby={undefined}>
              <DialogHeader>
                <DialogTitle>{preview.title}</DialogTitle>
              </DialogHeader>
              <SecurePlayer {...preview} autoStart />
            </DialogContent>
          </Dialog>
        ) : null}
        {hasKinescope && !uploading ? (
          <>
            <Button
              variant="secondary"
              iconStart={<RefreshCw />}
              onClick={async () => {
                const result = await refresh();
                if ("error" in result) return setError(result.error);
                setCurrent(result.status);
                router.refresh();
              }}
            >
              {t("refreshStatus")}
            </Button>
            <ConfirmButton
              label={t("removeVideo")}
              title={t("removeVideoTitle")}
              description={t("removeVideoText")}
              action={remove}
              variant="secondary"
              icon={<Trash2 />}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}
