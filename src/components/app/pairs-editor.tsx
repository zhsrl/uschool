"use client";

import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { ExerciseEditor, type EditorProps } from "@/components/app/exercise-editor";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { newPair, type Pair, type PairsDraft } from "@/lib/exercise";

export function PairsEditor({ initial, ...frame }: EditorProps<PairsDraft>) {
  const [draft, setDraft] = useState(initial);
  const t = useTranslations("Editor");
  const setPairs = (change: (pairs: Pair[]) => Pair[]) => setDraft((current) => ({ ...current, pairs: change(current.pairs) }));
  const set = (id: string, patch: Partial<Pair>) => setPairs((pairs) => pairs.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const field = (pair: Pair, side: "left" | "right", n: number) => (
    <div className="min-w-0 flex-1">
      <Input
        data-center
        aria-label={t(side === "left" ? "pairLeft" : "pairRight", { n })}
        placeholder={t("word")}
        maxLength={80}
        value={pair[side]}
        onChange={(event) => set(pair.id, { [side]: event.target.value })}
      />
    </div>
  );

  return (
    <ExerciseEditor {...frame} draft={draft} onTitle={(title) => setDraft((current) => ({ ...current, title }))}>
      <ol className="flex flex-col gap-100">
        {draft.pairs.map((pair, i) => (
          <li key={pair.id} className="flex items-center gap-100">
            <div className="flex min-w-0 flex-1 items-center">
              {field(pair, "left", i + 1)}
              {/* Коннектор между половинами пары. */}
              <span aria-hidden="true" className="w-300 shrink-0 border-t border-text-subtle" />
              {field(pair, "right", i + 1)}
            </div>
            <IconButton
              label={t("deletePair", { n: i + 1 })}
              icon={<X />}
              size="s"
              tooltip={false}
              disabled={draft.pairs.length < 3}
              onClick={() => setPairs((pairs) => pairs.filter((p) => p.id !== pair.id))}
            />
          </li>
        ))}
      </ol>
      <div className="flex justify-center">
        <Button variant="ghost" iconStart={<Plus />} onClick={() => setPairs((pairs) => [...pairs, newPair()])}>
          {t("addPair")}
        </Button>
      </div>
    </ExerciseEditor>
  );
}
