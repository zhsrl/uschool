"use client";

import { useTranslations } from "next-intl";
import { ChevronDown, Settings } from "lucide-react";
import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/app/admin-controls";
import { EditDialog } from "@/components/app/edit-dialog";
import { AreaField, TextField } from "@/components/app/fields";
import { ItemMenu } from "@/components/app/item-menu";
import { DragHandle, useSortable } from "@/components/app/sortable";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import type { ActionResult } from "@/lib/types";

export type ModuleItem = {
  id: string;
  title: string;
  description: string;
  note: string;
  /** Кнопка «+ Урок»: работает и у свёрнутого модуля. */
  action: ReactNode;
  /** Список уроков. */
  body: ReactNode;
  save: (form: FormData) => Promise<ActionResult>;
  remove: () => Promise<ActionResult>;
};

/** Модули курса: открыт только один, порядок меняют перетаскиванием за ручку или стрелками на ней. */
export function ModuleAccordion({
  items,
  reorder,
}: {
  items: ModuleItem[];
  reorder: (ids: string[]) => Promise<ActionResult>;
}) {
  const t = useTranslations("Manage");
  const [open, setOpen] = useState<string | null>(null);
  const { order, register, place, grab, nudge } = useSortable(
    items.map((item) => item.id),
    reorder,
  );
  const byId = new Map(items.map((item) => [item.id, item]));

  return (
    <div className="flex flex-col gap-150">
      {order.map((id, i) => {
        const item = byId.get(id);
        if (!item) return null;
        const { offset, className } = place(i);
        return (
          <div
            key={id}
            ref={register(id)}
            data-drag-offset={offset ? "" : undefined}
            style={{ "--drag-y": `${offset}px` }}
            className={`rounded-400 ${className}`}
          >
            <ModuleCard
              item={item}
              title={t("moduleN", { n: i + 1, title: item.title })}
              expanded={open === id}
              toggle={() => setOpen((current) => (current === id ? null : id))}
              sortable={order.length > 1}
              onGrab={(event) => grab(event, i)}
              onNudge={(event) => nudge(event, i)}
            />
          </div>
        );
      })}
    </div>
  );
}

function ModuleCard({
  item,
  title,
  expanded,
  toggle,
  sortable,
  onGrab,
  onNudge,
}: {
  item: ModuleItem;
  title: string;
  expanded: boolean;
  toggle: () => void;
  sortable: boolean;
  onGrab: (event: PointerEvent<HTMLButtonElement>) => void;
  onNudge: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const t = useTranslations("Manage");
  const bodyId = useId();
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const close = () => setDialog(null);
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-100">
        <DragHandle name={item.title} disabled={!sortable} onPointerDown={onGrab} onKeyDown={onNudge} />
        <h2 className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={bodyId}
            onClick={toggle}
            className="flex w-full cursor-pointer flex-col rounded-200 text-left"
          >
            <span className="text-title-m wrap-break-word">{title}</span>
            <span className="text-body-s text-text-muted">{item.note}</span>
          </button>
        </h2>
        {/* На телефоне кнопки уходят второй строкой, чтобы название не сжималось. */}
        <div className="order-last flex w-full items-center gap-100 bp-200:order-none bp-200:w-auto">
          {item.action}
          <ItemMenu
            onEdit={() => setDialog("edit")}
            onDelete={() => setDialog("delete")}
            trigger={<IconButton label={t("moduleSettings", { title: item.title })} icon={<Settings />} size="s" tooltip={false} />}
          />
        </div>
        <IconButton
          label={t(expanded ? "collapse" : "expand", { title })}
          icon={<ChevronDown className={expanded ? "rotate-180" : undefined} />}
          aria-expanded={expanded}
          aria-controls={bodyId}
          tooltip={false}
          onClick={toggle}
        />
      </div>
      <div id={bodyId} hidden={!expanded}>
        {item.body}
      </div>

      <EditDialog open={dialog === "edit"} onClose={close} title={t("editModule")} save={item.save}>
        <TextField label={t("moduleName")} name="title" defaultValue={item.title} maxLength={160} required />
        <AreaField label={t("description")} optional name="description" defaultValue={item.description} rows={3} />
      </EditDialog>

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(next) => !next && close()}
        label={t("deleteModule")}
        title={t("deleteModuleTitle", { title: item.title })}
        description={t("deleteModuleText")}
        action={item.remove}
      />
    </Card>
  );
}
