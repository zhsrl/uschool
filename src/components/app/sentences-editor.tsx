"use client";

import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import { useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { ExerciseEditor, type EditorProps } from "@/components/app/exercise-editor";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { newSentence, type Sentence, type SentencesDraft } from "@/lib/exercise";

export function SentencesEditor({ initial, ...frame }: EditorProps<SentencesDraft>) {
  const [draft, setDraft] = useState(initial);
  const t = useTranslations("Editor");
  const setSentences = (change: (sentences: Sentence[]) => Sentence[]) =>
    setDraft((current) => ({ ...current, sentences: change(current.sentences) }));
  const setWords = (id: string, change: (words: string[]) => string[]) =>
    setSentences((sentences) => sentences.map((s) => (s.id === id ? { ...s, words: change(s.words) } : s)));

  return (
    <ExerciseEditor {...frame} draft={draft} onTitle={(title) => setDraft((current) => ({ ...current, title }))}>
      <p className="text-body-s text-text-muted">
        {t("sentencesHelp")}
      </p>
      <ol className="flex flex-col gap-150">
        {draft.sentences.map((sentence, i) => (
          <li key={sentence.id} className="flex flex-col gap-100 rounded-300 bg-sunken p-200">
            <div className="flex items-center justify-between gap-150">
              <span className="text-label-m text-text-muted">{`${i + 1} / ${draft.sentences.length}`}</span>
              <IconButton
                label={t("deleteSentence", { n: i + 1 })}
                icon={<X />}
                size="s"
                tooltip={false}
                disabled={draft.sentences.length < 2}
                onClick={() => setSentences((sentences) => sentences.filter((s) => s.id !== sentence.id))}
              />
            </div>
            <Words words={sentence.words} change={(next) => setWords(sentence.id, next)} />
          </li>
        ))}
      </ol>
      <div className="flex justify-center">
        <Button variant="ghost" iconStart={<Plus />} onClick={() => setSentences((sentences) => [...sentences, newSentence()])}>
          {t("addSentence")}
        </Button>
      </div>
    </ExerciseEditor>
  );
}

function Words({ words, change }: { words: string[]; change: (next: (words: string[]) => string[]) => void }) {
  const t = useTranslations("Editor");
  /** Заменяет слово номер at на несколько и ставит курсор в последнее добавленное. */
  function insert(at: number, parts: string[], field: HTMLInputElement) {
    const list = field.closest("ul");
    change((all) => [...all.slice(0, at), ...parts, ...all.slice(at + 1)]);
    requestAnimationFrame(() => list?.querySelectorAll("input")[at + parts.length - 1]?.focus());
  }

  function paste(event: ClipboardEvent<HTMLInputElement>, at: number) {
    const parts = event.clipboardData.getData("text").trim().split(/\s+/);
    if (parts.length < 2) return;
    event.preventDefault();
    // Пустые клетки после вставленных слов больше не нужны.
    const list = event.currentTarget.closest("ul");
    change((all) => [...all.slice(0, at), ...parts, ...all.slice(at + 1).filter(Boolean)]);
    requestAnimationFrame(() => list?.querySelectorAll("input")[at + parts.length - 1]?.focus());
  }

  function enter(event: KeyboardEvent<HTMLInputElement>, at: number) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    insert(at, [words[at], ""], event.currentTarget);
  }

  return (
    <ul className="flex flex-wrap items-center gap-100">
      {words.map((word, i) => (
        <li key={i} className="flex items-center gap-050 rounded-200 bg-canvas pr-050 focus-within:outline-2 focus-within:outline-accent-text">
          <input
            aria-label={t("wordN", { n: i + 1 })}
            placeholder={t("word")}
            maxLength={40}
            size={Math.max(word.length, word ? 3 : 13)}
            value={word}
            className="h-500 max-w-full bg-transparent px-150 text-body-l text-text outline-none placeholder:text-text-subtle bp-200:text-body-m"
            onChange={(event) => change((all) => all.map((w, n) => (n === i ? event.target.value : w)))}
            onPaste={(event) => paste(event, i)}
            onKeyDown={(event) => enter(event, i)}
          />
          <IconButton
            label={t("deleteWord", { n: i + 1 })}
            icon={<X />}
            size="s"
            tooltip={false}
            disabled={words.length < 3}
            onClick={() => change((all) => all.filter((_, n) => n !== i))}
          />
        </li>
      ))}
      <li>
        <IconButton label={t("addWord")} icon={<Plus />} onClick={() => change((all) => [...all, ""])} />
      </li>
    </ul>
  );
}
