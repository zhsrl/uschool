"use client";

import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/types";

/** Кнопка «+ …», открывающая диалог с названием: новый курс, модуль или урок. */
export function CreateDialog({
  trigger,
  title,
  submit,
  action,
  variant = "primary",
  size = "m",
  children,
}: {
  trigger: string;
  title: string;
  submit: string;
  action: (form: FormData) => Promise<ActionResult>;
  variant?: "primary" | "secondary";
  size?: "s" | "m";
  /** Дополнительные поля под названием. */
  children?: ReactNode;
}) {
  const t = useTranslations("Manage");
  const tCommon = useTranslations("Common");
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size} iconStart={<Plus />}>
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <ActionForm
          action={async (form) => {
            const result = await action(form);
            if (!result?.error) setOpen(false);
            return result;
          }}
        >
          <FormField label={t("name")}>
            <Input name="title" maxLength={160} autoComplete="off" required />
          </FormField>
          {children}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{tCommon("cancel")}</Button>
            </DialogClose>
            <SubmitButton>{submit}</SubmitButton>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
