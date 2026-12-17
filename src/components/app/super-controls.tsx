"use client";

import { useTranslations } from "next-intl";
import { KeyRound, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { changeSuperPassword, createSchool } from "@/app/super/actions";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { TextField } from "@/components/app/fields";
import { PLAN_NAMES } from "@/components/app/super-plan";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Select, SelectItem } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/types";

/** Временный пароль админа: показывается один раз. */
function TemporaryPassword({ password }: { password: string }) {
  const t = useTranslations("Super");
  return (
    <Alert
      tone="warning"
      title={t("givePassword")}
      action={
        <Button
          variant="secondary"
          size="s"
          onClick={() => navigator.clipboard.writeText(password).then(() => toast({ title: t("copied") }))}
        >
          {t("copy")}
        </Button>
      }
    >
      <code className="font-mono text-code-m break-all">{password}</code>
    </Alert>
  );
}

export function CreateSchoolDialog() {
  const t = useTranslations("Super");
  const tCommon = useTranslations("Common");
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState<string>();
  const [plan, setPlan] = useState("trial");

  function change(next: boolean) {
    setOpen(next);
    if (!next) {
      setPassword(undefined);
      setPlan("trial");
    }
  }
  // Пока пароль на экране, случайный клик мимо или Esc не должны его потерять.
  const keep = (event: Event) => {
    if (password) event.preventDefault();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button iconStart={<Plus />}>{t("newSchool")}</Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} onInteractOutside={keep} onEscapeKeyDown={keep}>
        <DialogHeader>
          <DialogTitle>{password ? t("schoolCreated") : t("newSchool")}</DialogTitle>
        </DialogHeader>
        {password ? (
          <>
            <TemporaryPassword password={password} />
            <DialogFooter>
              <DialogClose asChild>
                <Button>{t("done")}</Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          <ActionForm
            action={async (form) => {
              const result = await createSchool(form);
              if (result?.password) setPassword(result.password);
              else if (!result?.error) change(false);
              return result;
            }}
          >
            <TextField label={t("name")} name="name" maxLength={120} autoComplete="off" required />
            <TextField label={t("address")} hint={t("addressHint")} name="slug" maxLength={40} autoComplete="off" required />
            <TextField label={t("adminEmail")} name="email" type="email" autoComplete="off" required />
            <FormField label={t("plan")}>
              <Select name="plan" value={plan} onValueChange={setPlan}>
                <SelectItem value="trial">{t("trialOption")}</SelectItem>
                {Object.entries(PLAN_NAMES).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </Select>
            </FormField>
            {/* У пробного периода срок один, выбирать нечего. */}
            {plan === "trial" ? null : (
              <FormField label={t("term")}>
                <Select name="term" defaultValue="month">
                  <SelectItem value="month">{t("monthOption")}</SelectItem>
                  <SelectItem value="year">{t("yearOption")}</SelectItem>
                  <SelectItem value="forever">{t("foreverOption")}</SelectItem>
                </Select>
              </FormField>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">{tCommon("cancel")}</Button>
              </DialogClose>
              <SubmitButton>{t("createButton")}</SubmitButton>
            </DialogFooter>
          </ActionForm>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function AdminPasswordButton({ action }: { action: () => Promise<ActionResult> }) {
  const t = useTranslations("Super");
  const [password, setPassword] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col items-start gap-100">
      <Button
        variant="secondary"
        size="s"
        iconStart={<KeyRound />}
        loading={pending}
        onClick={() =>
          start(async () => {
            const result = await action();
            if (result?.error) toast({ title: result.error, variant: "error" });
            setPassword(result?.password);
          })
        }
      >
        {t("newPassword")}
      </Button>
      {password ? <TemporaryPassword password={password} /> : null}
    </div>
  );
}

export function SuperPasswordForm() {
  const t = useTranslations("Super");
  return (
    <ActionForm action={changeSuperPassword} resetOnSuccess>
      <TextField label={t("newPasswordLabel")} name="password" type="password" autoComplete="new-password" minLength={12} required />
      <TextField label={t("again")} name="confirm" type="password" autoComplete="new-password" minLength={12} required />
      <SubmitButton>{t("changePassword")}</SubmitButton>
    </ActionForm>
  );
}
