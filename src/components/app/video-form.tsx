"use client";

import { useTranslations } from "next-intl";
import { Play } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { SecurePlayer } from "@/components/player/secure-player";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { ActionResult, Playback, VideoProvider } from "@/lib/types";

export function VideoForm({
  provider,
  url,
  saveLink,
  preview,
}: {
  provider: VideoProvider | null;
  url: string | null;
  saveLink: (form: FormData) => Promise<ActionResult>;
  preview: { load: () => Promise<Playback | { error: string }>; viewer: string; title: string; poster: string | null };
}) {
  const t = useTranslations("Media");
  // Видео из прежних источников пустое поле не должно удалить молча — для них ссылка обязательна.
  const other = provider !== null && provider !== "youtube";
  return (
    <div className="flex flex-col gap-200">
      <Alert tone="warning" title={t("youtubeTitle")}>
        <ul className="list-disc pl-250">
          {(["youtubeAccess", "youtubeEmbed", "youtubeLink"] as const).map((key) => (
            <li key={key}>{t.rich(key, { strong: (chunks) => <strong>{chunks}</strong> })}</li>
          ))}
        </ul>
      </Alert>

      {other ? <Alert title={t("otherSource")} /> : null}

      <ActionForm action={saveLink}>
        <FormField
          label={t("videoLink")}
          hint={other ? undefined : t("videoHint")}
        >
          <Input name="url" type="url" defaultValue={provider === "youtube" ? (url ?? "") : ""} required={other} />
        </FormField>
        <div className="flex flex-wrap items-center gap-100">
          <SubmitButton variant="secondary">{t("saveVideo")}</SubmitButton>
          {/* Показывает сохранённое видео, а не то, что сейчас набрано в поле. */}
          {provider ? (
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
        </div>
      </ActionForm>
    </div>
  );
}
