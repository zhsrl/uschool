"use client";

import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import { useRef, useState, useTransition, type ClipboardEvent, type KeyboardEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SEPARATORS = /[\s,;]+/;

/**
 * Список разрешённых email: набираете адрес и жмёте Enter, пробел или запятую — он становится чипом с кнопкой «×».
 * Можно вставить сразу много адресов. Дубли и регистр схлопываются. Принятые (студент уже в потоке) отмечены галочкой.
 */
export function EmailChips({
  initial,
  accepted,
  save,
}: {
  initial: string[];
  accepted: string[];
  save: (emails: string[]) => Promise<ActionResult>;
}) {
  const t = useTranslations("Cohort");
  const tCommon = useTranslations("Common");
  const [emails, setEmails] = useState<string[]>(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const done = new Set(accepted);
  const dirty = emails.length !== initial.length || emails.some((email) => !initial.includes(email));

  /** Разбирает текст на адреса. Некорректный остаётся в поле, чтобы его можно было поправить. */
  function commit(text: string, final: boolean) {
    const parts = text.split(SEPARATORS);
    // Последний кусок без разделителя ещё набирается, если не Enter/blur.
    const rest = final ? "" : (parts.pop() ?? "");
    const next = [...emails];
    let bad = "";
    for (const raw of parts.filter(Boolean)) {
      const email = raw.toLowerCase();
      if (!EMAIL.test(email) || email.length > 254) bad = bad ? `${bad} ${raw}` : raw;
      else if (!next.includes(email)) next.push(email);
    }
    setEmails(next);
    setDraft(bad ? `${bad} ${rest}`.trim() : rest);
    setError(bad ? t("badEmail", { email: bad }) : undefined);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === " " || event.key === "," || event.key === ";") {
      if (!draft.trim()) {
        if (event.key === "Enter") return; // пустое поле — Enter не отправляет форму
        event.preventDefault();
        return;
      }
      event.preventDefault();
      commit(draft, true);
    } else if (event.key === "Backspace" && !draft && emails.length) {
      setEmails(emails.slice(0, -1));
    }
  }

  function paste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");
    if (!SEPARATORS.test(text.trim())) return; // один адрес вставляется как обычно
    event.preventDefault();
    commit(`${draft} ${text}`, true);
  }

  function submit() {
    // Недописанный адрес в поле тоже сохраняем.
    const next = draft.trim() ? [...emails] : emails;
    if (draft.trim()) {
      const email = draft.trim().toLowerCase();
      if (!EMAIL.test(email)) return setError(t("badEmail", { email: draft.trim() }));
      if (!next.includes(email)) next.push(email);
    }
    start(async () => {
      const result = await save(next);
      if (result?.error) return setError(result.error);
      setEmails(next);
      setDraft("");
      setError(undefined);
      toast({ title: result?.message ?? tCommon("saved"), variant: "success" });
    });
  }

  return (
    <div className="flex flex-col gap-150">
      <div
        onClick={() => input.current?.focus()}
        className="flex min-h-600 cursor-text flex-wrap content-start items-center gap-100 rounded-300 bg-sunken p-100"
      >
        {emails.map((email) => (
          <span key={email} className="inline-flex h-400 max-w-full items-center gap-050 rounded-full bg-island pl-150 pr-050 text-label-m">
            {done.has(email) ? <Check aria-label={t("inStream")} className="size-200 shrink-0 text-success" /> : null}
            <span className="min-w-0 truncate">{email}</span>
            <button
              type="button"
              aria-label={t("removeEmail", { email })}
              onClick={() => setEmails(emails.filter((item) => item !== email))}
              className="inline-flex size-300 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-sunken"
            >
              <X aria-hidden="true" className="size-200" />
            </button>
          </span>
        ))}
        <input
          ref={input}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            // Разделитель внутри значения (автозаполнение, мобильная клавиатура) тоже завершает адрес.
            if (SEPARATORS.test(event.target.value.trim()) || /[\s,;]$/.test(event.target.value)) commit(event.target.value, false);
          }}
          onKeyDown={keyDown}
          onPaste={paste}
          onBlur={() => draft.trim() && commit(draft, true)}
          // type="text": у type="email" браузер срезает пробел в конце, и разделитель на мобильной клавиатуре не виден.
          type="text"
          inputMode="email"
          autoComplete="off"
          aria-label={t("addEmail")}
          placeholder={emails.length ? "" : "student@example.com"}
          className="h-400 min-w-0 flex-1 basis-800 bg-transparent px-100 text-body-m outline-none"
        />
      </div>
      {error ? <Alert tone="error" title={error} /> : null}
      <div className="flex items-center justify-between gap-150">
        <span className="text-body-s text-text-muted">{t("count", { count: emails.length })}</span>
        <Button loading={pending} onClick={submit} disabled={!dirty && !draft.trim()}>
          {t("saveList")}
        </Button>
      </div>
    </div>
  );
}
