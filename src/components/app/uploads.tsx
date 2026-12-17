"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { FileUpload, type FileRejection } from "@/components/ui/file-upload";
import { createClient } from "@/lib/supabase/client";
import type { ActionResult } from "@/lib/types";

type Bucket = "school-assets" | "lesson-files" | "lesson-videos";

const LIMITS: Record<Bucket, { accept?: string; maxSize: number; hint: "hintImages" | "hintFiles" | "hintVideos" }> = {
  "school-assets": { accept: "image/jpeg,image/png,image/webp", maxSize: 5 * 1024 * 1024, hint: "hintImages" },
  "lesson-files": { maxSize: 50 * 1024 * 1024, hint: "hintFiles" },
  // 50 МБ — общий лимит Storage на бесплатном тарифе; на платном поднимите здесь и в config.jsonc
  "lesson-videos": { accept: "video/mp4,video/webm", maxSize: 50 * 1024 * 1024, hint: "hintVideos" },
};

// Ключ в Storage не принимает кириллицу и пробелы: имя для людей хранится отдельно.
const extension = (name: string) => name.match(/\.[a-z0-9]{1,8}$/i)?.[0].toLowerCase() ?? "";

/** Файл уходит из браузера сразу в Storage (права проверяет RLS), затем путь сохраняет серверное действие. */
export function Uploader({
  bucket,
  folder,
  label,
  onUploaded,
}: {
  bucket: Bucket;
  folder: string;
  label: string;
  onUploaded: (path: string, name: string, size: number) => Promise<ActionResult>;
}) {
  const t = useTranslations("Media");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const router = useRouter();
  const { accept, maxSize, hint } = LIMITS[bucket];

  function upload(selected: File[]) {
    setFiles(selected);
    setError(undefined);
    const file = selected[0];
    if (!file) return;
    start(async () => {
      const storage = createClient().storage.from(bucket);
      const path = `${folder}/${crypto.randomUUID()}${extension(file.name)}`;
      const { error: uploadError } = await storage.upload(path, file, { contentType: file.type || undefined });
      if (uploadError) return setError(t("uploadFailed"));
      const result = await onUploaded(path, file.name, file.size);
      if (result?.error) {
        await storage.remove([path]);
        return setError(result.error);
      }
      setFiles([]);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-150">
      <FileUpload
        label={label}
        hint={pending ? t("uploading") : t(hint)}
        accept={accept}
        maxSize={maxSize}
        value={files}
        disabled={pending}
        onValueChange={upload}
        onReject={(rejections: FileRejection[]) =>
          setError(rejections[0]?.reason === "size" ? t("tooBig") : t("badFormat"))
        }
        getStatus={(file) => (pending && file === files[0] ? { state: "uploading" } : undefined)}
      />
      {error ? <Alert tone="error" title={error} /> : null}
    </div>
  );
}
