"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import "./exercise-editor.css";

export type EditorProps<Draft> = {
  initial: Draft;
  /** «Урок.упражнение», например 1.3. */
  number: string;
  backHref: string;
  isNew: boolean;
  save: (draft: Draft) => Promise<{ id: string } | { error: string }>;
};

/** Общая рамка редактора любого типа: номер с заголовком, содержимое, «Отмена» и «Сохранить». */
export function ExerciseEditor<Draft extends { title: string }>({
  draft,
  onTitle,
  number,
  backHref,
  isNew,
  save,
  children,
}: Omit<EditorProps<Draft>, "initial"> & { draft: Draft; onTitle: (title: string) => void; children: ReactNode }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const t = useTranslations("Editor");
  const tCommon = useTranslations("Common");

  function submit() {
    setError(undefined);
    start(async () => {
      const result = await save(draft);
      if ("error" in result) return setError(result.error);
      toast({ title: t("saved"), variant: "success" });
      // Новое упражнение получает свой адрес: повторное «Сохранить» не создаст копию.
      if (isNew) router.replace(`${backHref.split("?")[0]}/exercises/${result.id}`);
    });
  }

  return (
    <div className="flex flex-col gap-150">
      <Card>
        <div className="flex items-center gap-150">
          <span className="flex h-500 shrink-0 items-center rounded-200 bg-accent-subtle px-150 text-title-l text-accent-text">
            <span className="sr-only">{t("exercise")} </span>
            {number}
          </span>
          <div className="min-w-0 flex-1">
            <Input
              className="text-title-l bp-200:text-title-l"
              aria-label={t("title")}
              placeholder={t("titlePlaceholder")}
              maxLength={160}
              value={draft.title}
              onChange={(event) => onTitle(event.target.value)}
            />
          </div>
        </div>
        {children}
      </Card>

      {error ? <Alert tone="error" title={error} /> : null}
      <div className="grid grid-cols-2 gap-150">
        <Button asChild variant="secondary">
          <Link href={backHref}>{tCommon("cancel")}</Link>
        </Button>
        <Button loading={pending} onClick={submit}>{tCommon("save")}</Button>
      </div>
    </div>
  );
}
