"use client";

import { useTranslations } from "next-intl";
import { Settings } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { DialogScroll } from "@/components/app/dialog-scroll";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import type { ActionResult } from "@/lib/types";

/** Кнопка с шестерёнкой в шапке курса. Поля приходят с сервера, «Сохранить» и «Отмена» — общие внизу. */
export function CourseSettingsDialog({
  save,
  children,
}: {
  save: (form: FormData) => Promise<ActionResult>;
  children: ReactNode;
}) {
  const t = useTranslations("Manage");
  const tCommon = useTranslations("Common");
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <IconButton variant="secondary" label={t("courseSettings")} icon={<Settings />} tooltip={false} />
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t("courseSettings")}</DialogTitle>
        </DialogHeader>
        <DialogScroll>
          <ActionForm
            className="flex flex-col gap-300"
            action={async (form) => {
              const result = await save(form);
              if (!result?.error) setOpen(false);
              return result;
            }}
          >
            {children}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">{tCommon("cancel")}</Button>
              </DialogClose>
              <SubmitButton className="grid">{tCommon("save")}</SubmitButton>
            </DialogFooter>
          </ActionForm>
        </DialogScroll>
      </DialogContent>
    </Dialog>
  );
}
