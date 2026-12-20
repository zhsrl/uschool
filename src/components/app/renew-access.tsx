"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * Кнопка «Продлить доступ» у студента с истёкшим сроком. Ссылка задана в настройках курса — ведём по ней
 * в новой вкладке; не задана — показываем окно «Обратитесь к администратору».
 */
export function RenewAccess({ url }: { url: string | null }) {
  const t = useTranslations("Courses");
  const tCommon = useTranslations("Common");
  const [open, setOpen] = useState(false);

  if (url) {
    return (
      <Button asChild size="s">
        <a href={url} target="_blank" rel="noopener noreferrer">
          {t("renew")}
        </a>
      </Button>
    );
  }
  return (
    <>
      <Button size="s" onClick={() => setOpen(true)}>
        {t("renew")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("contactTitle")}</DialogTitle>
            <DialogDescription>{t("contactText")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{tCommon("close")}</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
