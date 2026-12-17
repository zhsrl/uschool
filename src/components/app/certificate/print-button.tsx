"use client";

import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

/** PDF делает сам браузер: в окне печати выбирают «Сохранить как PDF». Так шрифты всех языков остаются точными. */
export function PrintButton() {
  const t = useTranslations("Certificate");
  return (
    <Button iconStart={<Download />} onClick={() => window.print()}>
      {t("download")}
    </Button>
  );
}
