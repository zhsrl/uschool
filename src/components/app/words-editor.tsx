"use client";

import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { ExerciseEditor, type EditorProps } from "@/components/app/exercise-editor";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { newWord, type Word, type WordsDraft } from "@/lib/exercise";

export function WordsEditor({ initial, ...frame }: EditorProps<WordsDraft>) {
  const [draft, setDraft] = useState(initial);
  const t = useTranslations("Editor");
  const setWords = (change: (words: Word[]) => Word[]) => setDraft((current) => ({ ...current, words: change(current.words) }));
  const set = (id: string, patch: Partial<Word>) => setWords((words) => words.map((w) => (w.id === id ? { ...w, ...patch } : w)));

  return (
    <ExerciseEditor {...frame} draft={draft} onTitle={(title) => setDraft((current) => ({ ...current, title }))}>
      <ol className="flex flex-col gap-150">
        {draft.words.map((item, i) => (
          <li key={item.id} className="flex flex-col gap-100 rounded-300 bg-sunken p-200">
            <div className="flex items-center justify-between gap-150">
              <span className="text-label-m text-text-muted">{`${i + 1} / ${draft.words.length}`}</span>
              <IconButton
                label={t("deleteWord", { n: i + 1 })}
                icon={<X />}
                size="s"
                tooltip={false}
                disabled={draft.words.length < 2}
                onClick={() => setWords((words) => words.filter((w) => w.id !== item.id))}
              />
            </div>
            <Input
              data-center
              aria-label={t("hintFor", { n: i + 1 })}
              placeholder={t("hint")}
              maxLength={200}
              value={item.hint}
              onChange={(event) => set(item.id, { hint: event.target.value })}
            />
            <Input
              data-center
              aria-label={t("wordN", { n: i + 1 })}
              placeholder={t("word")}
              maxLength={30}
              value={item.word}
              onChange={(event) => set(item.id, { word: event.target.value })}
            />
          </li>
        ))}
      </ol>
      <div className="flex justify-center">
        <Button variant="ghost" iconStart={<Plus />} onClick={() => setWords((words) => [...words, newWord()])}>
          {t("addWord")}
        </Button>
      </div>
    </ExerciseEditor>
  );
}
