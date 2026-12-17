"use client";

import { Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { toast } from "@/components/ui/toast";

/** Ссылка с незаметной кнопкой копирования рядом. */
export function CopyLink({ url, label }: { url: string; label: string }) {
  const t = useTranslations("Common");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      toast({ title: t("copyFailed") });
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <span className="inline-flex max-w-full items-center gap-050">
      <a href={url} className="min-w-0 break-all underline">
        {url}
      </a>
      <IconButton size="s" label={label} icon={<Copy />} success={copied} onClick={copy} />
    </span>
  );
}
