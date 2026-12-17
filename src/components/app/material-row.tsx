"use client";

import { useTranslations } from "next-intl";
import { File, FileImage, FileText, FileVideo, MoreVertical, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/app/admin-controls";
import { ItemMenu } from "@/components/app/item-menu";
import { MaterialDialog } from "@/components/app/material-dialog";
import { IconButton } from "@/components/ui/icon-button";
import type { ActionResult, MaterialKind } from "@/lib/types";

export const MATERIAL_ICONS: Record<MaterialKind, LucideIcon> = {
  document: FileText,
  video: FileVideo,
  image: FileImage,
  other: File,
};

export type MaterialItem = {
  id: string;
  name: string;
  kind: MaterialKind;
  /** Куда ведёт название: облачная ссылка или выдача старого файла. */
  href: string;
  external: boolean;
  /** Ссылка для редактирования; у старых загруженных файлов её нет. */
  url: string | null;
};

/** Строка материала в админке: значок типа, название-ссылка, меню «Редактировать / Удалить». */
export function MaterialRow({
  item,
  update,
  remove,
}: {
  item: MaterialItem;
  update: (form: FormData) => Promise<ActionResult>;
  remove: () => Promise<ActionResult>;
}) {
  const t = useTranslations("Media");
  const tCommon = useTranslations("Common");
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const Icon = MATERIAL_ICONS[item.kind];
  return (
    <li className="flex items-center gap-150 rounded-300 bg-canvas p-150">
      <Icon aria-hidden="true" className="size-250 shrink-0 text-text-muted" />
      <a
        href={item.href}
        target={item.external ? "_blank" : undefined}
        rel={item.external ? "noopener noreferrer" : undefined}
        className="min-w-0 flex-1 truncate text-body-m"
      >
        {item.name}
      </a>
      <ItemMenu
        onEdit={() => setEditing(true)}
        onDelete={() => setConfirm(true)}
        trigger={<IconButton label={t("materialActions", { name: item.name })} icon={<MoreVertical />} size="s" tooltip={false} />}
      />
      <MaterialDialog
        key={`${item.name}|${item.url}|${item.kind}`}
        open={editing}
        onOpenChange={setEditing}
        action={update}
        values={{ name: item.name, url: item.url ?? "", kind: item.kind }}
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        label={tCommon("delete")}
        title={t("deleteMaterialTitle", { name: item.name })}
        description={t("deleteMaterialText")}
        action={remove}
      />
    </li>
  );
}
