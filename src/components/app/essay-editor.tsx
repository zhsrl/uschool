"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ExerciseEditor, type EditorProps } from "@/components/app/exercise-editor";
import { Textarea } from "@/components/ui/textarea";
import type { EssayDraft } from "@/lib/exercise";

export function EssayEditor({ initial, ...frame }: EditorProps<EssayDraft>) {
  const [draft, setDraft] = useState(initial);
  const t = useTranslations("Editor");
  return (
    <ExerciseEditor {...frame} draft={draft} onTitle={(title) => setDraft((current) => ({ ...current, title }))}>
      <Textarea
        aria-label={t("promptLabel")}
        placeholder={t("promptPlaceholder")}
        maxLength={2000}
        value={draft.prompt}
        onChange={(event) => setDraft((current) => ({ ...current, prompt: event.target.value }))}
      />
      <p className="text-body-s text-text-muted">
        {t("essayHelp")}
      </p>
    </ExerciseEditor>
  );
}
