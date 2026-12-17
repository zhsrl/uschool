"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { TextField } from "@/components/app/fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import type { ActionResult } from "@/lib/types";

/** Покупка или продление тарифа: срок, номер Kaspi и счёт на него. С blocked вместо формы — почему платить нельзя. */
export function PlanCheckout({
  label,
  title,
  prices,
  defaultTerm = "month",
  note,
  blocked,
  action,
  variant = "secondary",
}: {
  label: string;
  title: string;
  prices: Record<"month" | "year", { price: string }>;
  defaultTerm?: "month" | "year";
  note?: string;
  blocked?: string;
  action: (form: FormData) => Promise<ActionResult>;
  variant?: "primary" | "secondary";
}) {
  const t = useTranslations("Plan");
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant}>{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{blocked ?? t("invoiceInfo")}</DialogDescription>
        </DialogHeader>
        {blocked ? null : (
          <ActionForm
            action={async (form) => {
              const result = await action(form);
              if (!result?.error) setOpen(false);
              return result;
            }}
          >
            <RadioGroup name="term" defaultValue={defaultTerm} aria-label={t("term")}>
              <Radio value="month" label={t("monthTab")} description={prices.month.price} />
              <Radio value="year" label={t("yearTab")} description={prices.year.price} />
            </RadioGroup>
            <TextField
              label={t("kaspiPhone")}
              hint={note}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+7 700 123 45 67"
              maxLength={20}
              required
            />
            <SubmitButton className="grid">{t("sendInvoice")}</SubmitButton>
          </ActionForm>
        )}
      </DialogContent>
    </Dialog>
  );
}
