"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** Номер для заявок на тариф, только цифры: 77001234567. Пока не задан, кнопка открывает пояснение. */
const WHATSAPP = process.env.NEXT_PUBLIC_SALES_WHATSAPP?.replace(/\D/g, "");

/** Заявка на тариф без онлайн-оплаты (White-label): кнопка ведёт в WhatsApp с готовым текстом. */
export function PlanRequest({ label, message, variant = "secondary" }: { label: string; message: string; variant?: "primary" | "secondary" }) {
  const t = useTranslations("Plan");
  if (WHATSAPP) {
    return (
      <Button asChild variant={variant}>
        <a href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      </Button>
    );
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant={variant}>{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("contact")}</DialogTitle>
          <DialogDescription>{t("writeTo", { message })}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("gotIt")}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
