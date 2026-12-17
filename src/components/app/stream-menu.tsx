"use client";

import { useTranslations } from "next-intl";
import { Settings, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/app/admin-controls";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import type { ActionResult } from "@/lib/types";

/** Шестерёнка в шапке потока: меню из одного пункта «Удалить» с подтверждением. */
export function StreamMenu({ name, remove }: { name: string; remove: () => Promise<ActionResult> }) {
  const t = useTranslations("Cohort");
  const tCommon = useTranslations("Common");
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <IconButton label={t("settings")} icon={<Settings />} variant="secondary" tooltip={false} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="danger" onSelect={() => setConfirm(true)}>
            <Trash2 />
            {tCommon("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        label={t("delete")}
        title={t("deleteTitle", { name })}
        description={t("deleteText")}
        action={remove}
      />
    </>
  );
}
