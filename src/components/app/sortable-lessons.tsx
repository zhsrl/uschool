"use client";

import { useTranslations } from "next-intl";
import { MoreVertical } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ConfirmButton, ConfirmDialog } from "@/components/app/admin-controls";
import { EditDialog } from "@/components/app/edit-dialog";
import { AreaField, TextField } from "@/components/app/fields";
import { ItemMenu } from "@/components/app/item-menu";
import { DragHandle, useSortable } from "@/components/app/sortable";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import type { ActionResult } from "@/lib/types";

export type LessonItem = {
  id: string;
  title: string;
  description: string;
  /** «Черновик» или «Откроется …», если студенты урок пока не видят. */
  status: string | null;
  href: string;
  save: (form: FormData) => Promise<ActionResult>;
  remove: () => Promise<ActionResult>;
};

/** Уроки модуля: порядок меняют перетаскиванием, действия появляются при наведении. */
export function SortableLessons({
  items,
  reorder,
}: {
  items: LessonItem[];
  reorder: (ids: string[]) => Promise<ActionResult>;
}) {
  const { order, register, place, grab, nudge } = useSortable(
    items.map((item) => item.id),
    reorder,
  );
  const byId = new Map(items.map((item) => [item.id, item]));
  return (
    <ol className="flex flex-col gap-100">
      {order.map((id, i) => {
        const item = byId.get(id);
        if (!item) return null;
        const { offset, className } = place(i);
        return (
          <li
            key={id}
            ref={register(id)}
            data-drag-offset={offset ? "" : undefined}
            style={{ "--drag-y": `${offset}px` }}
            className={`group/lesson flex items-center gap-100 rounded-300 bg-canvas p-150 ${className}`}
          >
            <DragHandle
              name={item.title}
              disabled={order.length < 2}
              onPointerDown={(event) => grab(event, i)}
              onKeyDown={(event) => nudge(event, i)}
            />
            <span className="min-w-0 flex-1 truncate text-body-m">{item.title}</span>
            {item.status ? <Badge tone="neutral">{item.status}</Badge> : null}
            <LessonActions item={item} />
          </li>
        );
      })}
    </ol>
  );
}

function LessonActions({ item }: { item: LessonItem }) {
  const t = useTranslations("Manage");
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const close = () => setDialog(null);
  const description = t("deleteLessonText");
  return (
    // На мыши кнопки появляются при наведении и фокусе; на сенсорном экране наведения нет — видны всегда.
    <span
      className={`flex shrink-0 items-center gap-100 ${
        menu ? "" : "pointer-fine:opacity-0 pointer-fine:group-focus-within/lesson:opacity-100 pointer-fine:group-hover/lesson:opacity-100"
      }`}
    >
      <Button asChild variant="secondary" size="s">
        <Link href={item.href}>
          <span>
            {t.rich("openLesson", { short: (chunks) => chunks, rest: (chunks) => <span className="sr-only bp-100:not-sr-only">{chunks}</span> })}
          </span>
        </Link>
      </Button>
      <ItemMenu
        onOpenChange={setMenu}
        onEdit={() => setDialog("edit")}
        onDelete={() => setDialog("delete")}
        trigger={<IconButton label={t("lessonActions", { title: item.title })} icon={<MoreVertical />} size="s" tooltip={false} />}
      />

      <EditDialog open={dialog === "edit"} onClose={close} title={t("editLesson")} save={item.save}>
        <TextField label={t("lessonName")} name="title" defaultValue={item.title} maxLength={160} required />
        <AreaField label={t("description")} optional name="description" defaultValue={item.description} rows={4} />
        <div className="flex flex-col gap-100">
          <h3 className="text-label-m text-text">{t("lessonDeletion")}</h3>
          <Alert
            tone="error"
            title={t("irreversible")}
            action={
              <ConfirmButton
                variant="secondary"
                label={t("deleteLesson")}
                title={t("deleteLessonTitle", { title: item.title })}
                description={description}
                action={item.remove}
              />
            }
          >
            {t("deleteLessonShort")}
          </Alert>
        </div>
      </EditDialog>

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(next) => !next && close()}
        label={t("deleteLesson")}
        title={t("deleteLessonTitle", { title: item.title })}
        description={description}
        action={item.remove}
      />
    </span>
  );
}
