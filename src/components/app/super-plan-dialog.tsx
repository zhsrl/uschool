"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { setPlan } from "@/app/super/actions";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { PLAN_NAMES } from "@/components/app/super-plan";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Select, SelectItem } from "@/components/ui/select";
import type { Plan } from "@/lib/types";

/** Смена тарифа и срока школы. */
export function PlanDialog({ slug, plan }: { slug: string; plan: Plan | null }) {
  const t = useTranslations("Super");
  const tCommon = useTranslations("Common");
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>{t("extend")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("extend")}</DialogTitle>
          <DialogDescription>{t("extendText")}</DialogDescription>
        </DialogHeader>
        <ActionForm
          action={async (form) => {
            const result = await setPlan(slug, form);
            if (!result?.error) setOpen(false);
            return result;
          }}
        >
          <FormField label={t("plan")}>
            <Select name="plan" defaultValue={plan ?? "pro"}>
              {Object.entries(PLAN_NAMES).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </Select>
          </FormField>
          <FormField label={t("term")}>
            <Select name="term" defaultValue="month">
              <SelectItem value="month">{t("monthOption")}</SelectItem>
              <SelectItem value="year">{t("yearOption")}</SelectItem>
              <SelectItem value="forever">{t("foreverOption")}</SelectItem>
            </Select>
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{tCommon("cancel")}</Button>
            </DialogClose>
            <SubmitButton>{t("apply")}</SubmitButton>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
