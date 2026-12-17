"use client";

import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { TextField } from "@/components/app/fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Select, SelectItem } from "@/components/ui/select";
import { MATERIAL_KINDS } from "@/lib/materials";
import type { ActionResult, MaterialKind } from "@/lib/types";

export type MaterialValues = { name: string; url: string; kind: MaterialKind };

/** Диалог материала: название, ссылка на облачное хранилище и тип. Без `values` — новый материал. */
export function MaterialDialog({
  action,
  values,
  open,
  onOpenChange,
}: {
  action: (form: FormData) => Promise<ActionResult>;
  values?: MaterialValues;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const t = useTranslations("Media");
  const tCommon = useTranslations("Common");
  const tKinds = useTranslations("Materials");
  const [inner, setInner] = useState(false);
  const controlled = open !== undefined;
  const shown = controlled ? open : inner;
  const change = controlled ? (onOpenChange ?? (() => {})) : setInner;
  return (
    <Dialog open={shown} onOpenChange={change}>
      {controlled ? null : (
        <DialogTrigger asChild>
          <Button variant="secondary" iconStart={<Plus />} className="self-start">
            {t("addMaterial")}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{values ? t("editMaterial") : t("newMaterial")}</DialogTitle>
        </DialogHeader>
        <ActionForm
          action={async (form) => {
            const result = await action(form);
            if (!result?.error) change(false);
            return result;
          }}
        >
          <TextField label={t("name")} name="name" defaultValue={values?.name} maxLength={255} autoComplete="off" required />
          <TextField
            label={t("link")}
            hint={t("linkHint")}
            name="url"
            type="url"
            inputMode="url"
            placeholder="https://"
            defaultValue={values?.url}
            autoComplete="off"
            required
          />
          <FormField label={t("kind")}>
            <Select name="kind" aria-label={t("kindLabel")} defaultValue={values?.kind ?? "document"}>
              {MATERIAL_KINDS.map((value) => (
                <SelectItem key={value} value={value}>
                  {tKinds(value)}
                </SelectItem>
              ))}
            </Select>
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{tCommon("cancel")}</Button>
            </DialogClose>
            <SubmitButton>{values ? tCommon("save") : tCommon("add")}</SubmitButton>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
