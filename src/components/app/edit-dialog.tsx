"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { DialogScroll } from "@/components/app/dialog-scroll";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/types";

/** Попап редактирования: прокручиваемая форма, внизу «Отмена» и «Сохранить». */
export function EditDialog({
  open,
  onClose,
  title,
  save,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  save: (form: FormData) => Promise<ActionResult>;
  children: ReactNode;
}) {
  const tCommon = useTranslations("Common");
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogScroll>
          <ActionForm
            className="flex flex-col gap-300"
            action={async (form) => {
              const result = await save(form);
              if (!result?.error) onClose();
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
