"use client";

import { useTranslations } from "next-intl";
import { Fragment, useRef, useState } from "react";
import { Brackets } from "lucide-react";
import { ExerciseEditor, type EditorProps } from "@/components/app/exercise-editor";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { splitGaps, type GapsDraft } from "@/lib/exercise";

const chip = "inline-flex min-h-500 items-center rounded-200 bg-canvas px-150 text-body-l text-text inset-ring inset-ring-text-subtle";

export function GapsEditor({ initial, ...frame }: EditorProps<GapsDraft>) {
  const [draft, setDraft] = useState(initial);
  const t = useTranslations("Editor");
  const field = useRef<HTMLTextAreaElement>(null);
  const { parts, gaps } = splitGaps(draft.text);
  const words = gaps.filter(Boolean);
  const setText = (text: string) => setDraft((current) => ({ ...current, text }));

  /** Берёт выделенное в скобки — удобно на телефоне, где скобки набирать долго. */
  function wrap() {
    const input = field.current;
    if (!input) return;
    const { selectionStart: from, selectionEnd: to, value } = input;
    const picked = value.slice(from, to);
    // Пробелы по краям выделения оставляем снаружи скобок.
    const word = picked.trim();
    const start = from + (picked.length - picked.trimStart().length);
    setText(`${value.slice(0, start)}[${word}]${value.slice(start + word.length)}`);
    requestAnimationFrame(() => {
      input.focus();
      // Без выделения курсор встаёт между скобками.
      const at = start + 1 + (word ? word.length + 1 : 0);
      input.setSelectionRange(at, at);
    });
  }

  return (
    <ExerciseEditor {...frame} draft={draft} onTitle={(title) => setDraft((current) => ({ ...current, title }))}>
      <p className="text-body-s text-text-muted">
        {t("gapsHelp")}
      </p>
      <Textarea
        ref={field}
        aria-label={t("gapsText")}
        placeholder={t("gapsPlaceholder")}
        rows={6}
        maxRows={16}
        maxLength={5000}
        value={draft.text}
        onChange={(event) => setText(event.target.value)}
      />
      <div>
        <Button variant="secondary" iconStart={<Brackets />} onClick={wrap}>
          {t("makeGap")}
        </Button>
      </div>

      {words.length ? (
        <section aria-label={t("asStudent")} className="flex flex-col gap-150">
          <p className="text-label-m text-text-muted">{t("asStudentGaps", { count: words.length })}</p>
          <ul className="flex flex-wrap gap-100 rounded-300 bg-sunken p-200">
            {words.map((word, i) => (
              <li key={i} className={chip}>{word}</li>
            ))}
          </ul>
          <div className="rounded-300 bg-sunken p-200 text-body-l wrap-break-word whitespace-pre-wrap text-text">
            {parts.map((part, i) => (
              <Fragment key={i}>
                {part}
                {i < gaps.length ? <span className={`${chip} mx-050 my-050 min-w-800 justify-center align-middle`}>{gaps[i]}</span> : null}
              </Fragment>
            ))}
          </div>
        </section>
      ) : null}
    </ExerciseEditor>
  );
}
