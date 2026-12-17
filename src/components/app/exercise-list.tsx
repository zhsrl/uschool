"use client";

import { useTranslations } from "next-intl";
import { MoreVertical, PencilLine, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/app/admin-controls";
import { DialogScroll } from "@/components/app/dialog-scroll";
import { EXERCISE_ICONS, ExerciseIcon } from "@/components/app/exercise-icon";
import { ItemMenu } from "@/components/app/item-menu";
import { DragHandle, useSortable } from "@/components/app/sortable";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { type ExerciseType } from "@/lib/exercise";
import type { ActionResult } from "@/lib/types";

export type ExerciseItem = {
  id: string;
  type: ExerciseType;
  title: string;
  note: string;
  href: string;
  remove: () => Promise<ActionResult>;
};

/** Упражнения урока: виджет на каждое, порядок меняют перетаскиванием. */
export function ExerciseList({
  items,
  newPath,
  reorder,
}: {
  items: ExerciseItem[];
  newPath: string;
  reorder: (ids: string[]) => Promise<ActionResult>;
}) {
  const t = useTranslations("ExerciseList");
  const { order, register, place, grab, nudge } = useSortable(
    items.map((item) => item.id),
    reorder,
  );
  const byId = new Map(items.map((item) => [item.id, item]));

  if (!items.length) {
    return (
      <EmptyState
        size="s"
        title={t("emptyTitle")}
        description={t("emptyText")}
        icon={<PencilLine />}
        action={<TypePicker newPath={newPath} />}
      />
    );
  }

  return (
    <div className="flex flex-col items-start gap-200">
      <ol className="flex w-full flex-col gap-100">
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
              className={`flex items-center gap-100 rounded-300 bg-canvas p-150 ${className}`}
            >
              <DragHandle
                name={item.title}
                disabled={order.length < 2}
                onPointerDown={(event) => grab(event, i)}
                onKeyDown={(event) => nudge(event, i)}
              />
              <ExerciseIcon type={item.type} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body-m">{item.title}</span>
                <span className="truncate text-body-s text-text-muted">{item.note}</span>
              </span>
              <Button asChild variant="secondary" size="s">
                <Link href={item.href}>
                  <span>
                    {t.rich("openFull", { short: (chunks) => chunks, rest: (chunks) => <span className="sr-only bp-100:not-sr-only">{chunks}</span> })}
                  </span>
                </Link>
              </Button>
              <ExerciseMenu item={item} />
            </li>
          );
        })}
      </ol>
      <TypePicker newPath={newPath} />
    </div>
  );
}

function ExerciseMenu({ item }: { item: ExerciseItem }) {
  const t = useTranslations("ExerciseList");
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <ItemMenu
        onEdit={() => router.push(item.href)}
        onDelete={() => setConfirm(true)}
        trigger={<IconButton label={t("actions", { title: item.title })} icon={<MoreVertical />} size="s" tooltip={false} />}
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        label={t("delete")}
        title={t("deleteTitle", { title: item.title })}
        description={t("deleteText")}
        action={item.remove}
      />
    </>
  );
}

const TYPES = ["quiz", "words", "sentences", "pairs", "columns", "gaps", "truefalse", "essay"] as const;

/** Выбор типа упражнения. Настройка открывается отдельной страницей. */
function TypePicker({ newPath }: { newPath: string }) {
  const t = useTranslations("ExerciseList");
  const tTypes = useTranslations("ExerciseTypes");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" iconStart={<Plus />}>{t("add")}</Button>
      </DialogTrigger>
      <DialogContent size="l">
        <DialogHeader>
          <DialogTitle>{t("add")}</DialogTitle>
          <DialogDescription>{t("choose")}</DialogDescription>
        </DialogHeader>
        <DialogScroll>
          <ul className="grid gap-150 bp-100:grid-cols-2">
            {TYPES.map((type) => {
              const Icon = EXERCISE_ICONS[type];
              return (
                <li key={type}>
                  <Link href={`${newPath}?type=${type}`} className="flex h-full flex-col gap-150 rounded-300 bg-canvas p-200 hover:bg-hover">
                    <Icon aria-hidden="true" className="size-400 text-accent-text" />
                    <span className="text-title-m text-text">{tTypes(type)}</span>
                    <span className="text-body-s text-text-muted">{t(type)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </DialogScroll>
      </DialogContent>
    </Dialog>
  );
}
