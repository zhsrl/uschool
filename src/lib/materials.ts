import type { Attachment, MaterialKind } from "@/lib/types";

/** Виды материалов; подписи — в разделе Materials файлов сообщений. */
export const MATERIAL_KINDS: MaterialKind[] = ["document", "video", "image", "other"];

/** Куда ведёт материал: облачная ссылка или, у старых записей, выдача файла из хранилища. */
export function materialHref(slug: string, material: Attachment) {
  return material.url ?? `/${slug}/attachments/${material.id}`;
}
