"use client";

import { Eye, EyeOff, KeyRound, Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/types";

const MASK = "••••••••••••••••••••";

/** Одно поле ключа: маска с глазом (показать сохранённый ключ) и карандашом (ввести новый). */
function KeyField({
  label,
  hint,
  name,
  savedHint,
  reveal,
}: {
  label: string;
  hint: string;
  name: string;
  savedHint: string | null;
  reveal: () => Promise<{ error: string } | { token: string }>;
}) {
  const t = useTranslations("Kinescope");
  const [editing, setEditing] = useState(!savedHint);
  const [shown, setShown] = useState(false);
  const [secret, setSecret] = useState<string>();
  const [loading, start] = useTransition();
  const [problem, setProblem] = useState<string>();
  const locked = Boolean(savedHint) && !editing;

  const toggleSaved = () => {
    if (secret !== undefined) return setSecret(undefined);
    start(async () => {
      setProblem(undefined);
      const result = await reveal();
      if ("error" in result) setProblem(result.error);
      else setSecret(result.token);
    });
  };

  return (
    <FormField label={label} hint={problem ?? hint} error={problem}>
      {locked ? (
        <Input
          key="saved"
          value={secret ?? `${MASK}${savedHint}`}
          readOnly
          aria-label={label}
          suffix={
            <span className="flex items-center gap-050">
              <IconButton
                size="s"
                label={secret !== undefined ? t("hideKey") : t("showKey")}
                icon={secret !== undefined ? <EyeOff /> : <Eye />}
                disabled={loading}
                onClick={toggleSaved}
              />
              <IconButton
                size="s"
                label={t("change")}
                icon={<Pencil />}
                onClick={() => setEditing(true)}
              />
            </span>
          }
        />
      ) : (
        <Input
          key="edit"
          name={name}
          type={shown ? "text" : "password"}
          autoComplete="off"
          maxLength={64}
          autoFocus={editing && Boolean(savedHint)}
          suffix={
            <IconButton
              size="s"
              label={shown ? t("hideKey") : t("showKey")}
              icon={shown ? <EyeOff /> : <Eye />}
              onClick={() => setShown((value) => !value)}
            />
          }
        />
      )}
    </FormField>
  );
}

/** Кнопка «+ API ключ» в шапке блока и диалог с двумя токенами. */
export function KinescopeKeysDialog({
  save,
  reveal,
  uploadHint,
  manageHint,
}: {
  save: (form: FormData) => Promise<ActionResult>;
  reveal: (
    which: "upload" | "manage",
  ) => Promise<{ error: string } | { token: string }>;
  uploadHint: string | null;
  manageHint: string | null;
}) {
  const t = useTranslations("Kinescope");
  const tCommon = useTranslations("Common");
  const [open, setOpen] = useState(false);
  const saved = Boolean(uploadHint && manageHint);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" iconStart={saved ? <KeyRound /> : <Plus />}>
          {saved ? t("keys") : t("addKey")}
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t("keysTitle")}</DialogTitle>
        </DialogHeader>
        <ActionForm
          action={async (form) => {
            const result = await save(form);
            if (!result?.error) {
              setOpen(false);
              toast({ title: t("keysSaved"), variant: "success" });
            }
            return result;
          }}
        >
          <KeyField
            label={t("uploadToken")}
            hint={t("uploadTokenHint")}
            name="uploadToken"
            savedHint={uploadHint}
            reveal={() => reveal("upload")}
          />
          <KeyField
            label={t("manageToken")}
            hint={t("manageTokenHint")}
            name="manageToken"
            savedHint={manageHint}
            reveal={() => reveal("manage")}
          />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                {tCommon("cancel")}
              </Button>
            </DialogClose>
            <SubmitButton>{tCommon("save")}</SubmitButton>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
