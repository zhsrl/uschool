"use client";

import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/app/admin-controls";
import { IconButton } from "@/components/ui/icon-button";
import type { ActionResult } from "@/lib/types";

/** Иконка-корзина в строке студента потока; подтверждение — в диалоге. */
export function RemoveFromStream({ name, remove }: { name: string; remove: () => Promise<ActionResult> }) {
  const t = useTranslations("Cohort");
  const [open, setOpen] = useState(false);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      label={t("removeFrom")}
      title={t("removeTitle", { name })}
      description={t("removeText")}
      action={remove}
      trigger={<IconButton label={t("removeFrom")} icon={<Trash2 />} size="s" />}
    />
  );
}
