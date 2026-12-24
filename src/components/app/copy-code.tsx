"use client";

import { useTranslations } from "next-intl";
import { Copy } from "lucide-react";
import { useState } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { toast } from "@/components/ui/toast";

/** Код потока крупно, рядом кнопка копирования. */
export function CopyCode({ code, label }: { code: string; label?: string }) {
  const t = useTranslations("Cohort");
  label ??= t("copyCode");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      toast({ title: t("copyCodeFailed") });
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-050">
      <code className="min-w-0 font-mono text-code-m break-all">{code}</code>
      <IconButton size="s" label={label} icon={<Copy />} success={copied} onClick={copy} />
    </span>
  );
}
