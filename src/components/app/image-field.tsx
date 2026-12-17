import { useTranslations } from "next-intl";
import Image from "next/image";
import { ConfirmButton } from "@/components/app/admin-controls";
import { Uploader } from "@/components/app/uploads";
import type { ActionResult } from "@/lib/types";

/** Пока картинки нет — загрузка; когда есть — превью. Чтобы заменить, сначала удаляют. */
export function ImageField({
  url,
  folder,
  label,
  save,
  removeLabel,
  confirmTitle = `${removeLabel}?`,
  note,
  fit = "cover",
  backdrop,
  tile = false,
}: {
  url: string | null;
  folder: string;
  label: string;
  save: (path: string | null) => Promise<ActionResult>;
  /** «Удалить логотип», «Удалить обложку»… */
  removeLabel: string;
  /** Заголовок подтверждения, если на кнопке коротко. */
  confirmTitle?: string;
  /** Какое соотношение сторон нужно. */
  note?: string;
  /** contain — для логотипа: показать целиком, не обрезая. */
  fit?: "cover" | "contain";
  /** Фон превью логотипа — тот, для которого он сделан, при любой теме сайта. */
  backdrop?: "light" | "dark";
  /** Плитка одного размера и с картинкой, и без неё — для сетки. */
  tile?: boolean;
}) {
  const t = useTranslations("Media");
  const remove = (
    <ConfirmButton
      variant="secondary"
      label={removeLabel}
      title={confirmTitle}
      description={t("fileDelete")}
      action={save.bind(null, null)}
    />
  );
  return (
    <div className="flex flex-col gap-150">
      {note ? <p className="text-body-s text-text-muted">{note}</p> : null}
      {url ? (
        <>
          <div
            data-theme={backdrop}
            className={`group relative aspect-16/9 w-full overflow-hidden rounded-300 ${tile ? "" : "max-w-overlay-300"} ${backdrop === "light" ? "bg-island" : backdrop === "dark" ? "bg-canvas" : "bg-sunken"}`}
          >
            <Image src={url} alt="" fill unoptimized className={fit === "cover" ? "object-cover" : "object-contain p-200"} />
            {tile ? (
              // Прячем только там, где есть мышь: на сенсорном экране навести нечем.
              <div className="absolute inset-0 flex items-center justify-center transition duration-200 ease-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100">
                {remove}
              </div>
            ) : null}
          </div>
          {tile ? null : <div>{remove}</div>}
        </>
      ) : (
        // Зона загрузки той же высоты, что и превью, чтобы ряды сетки не прыгали.
        <div data-image-tile={tile || undefined}>
          <Uploader bucket="school-assets" folder={folder} label={label} onUploaded={save} />
        </div>
      )}
    </div>
  );
}
