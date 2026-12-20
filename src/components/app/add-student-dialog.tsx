"use client";

import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { useState } from "react";
import { AccessTermPicker, FOREVER } from "@/components/app/access-term";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { PasswordNotice } from "@/components/app/admin-controls";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import type { AccessTerm } from "@/lib/access";
import type { ActionResult } from "@/lib/types";

export function AddStudentDialog({
  courses,
  action,
}: {
  courses: { id: string; title: string }[];
  action: (form: FormData) => Promise<ActionResult>;
}) {
  const t = useTranslations("StudentForm");
  const tCommon = useTranslations("Common");
  const tAuth = useTranslations("Auth");
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState<string>();
  const [term, setTerm] = useState<AccessTerm>(FOREVER);

  function change(next: boolean) {
    setOpen(next);
    if (!next) setPassword(undefined);
    else setTerm(FOREVER);
  }

  // Пока пароль на экране, случайный клик мимо или Esc не должны его потерять.
  const keep = (event: Event) => {
    if (password) event.preventDefault();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button iconStart={<Plus />}>{t("add")}</Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} onInteractOutside={keep} onEscapeKeyDown={keep}>
        <DialogHeader>
          <DialogTitle>{password ? t("added") : t("new")}</DialogTitle>
        </DialogHeader>
        {password ? (
          <>
            <PasswordNotice password={password} />
            <DialogFooter>
              <DialogClose asChild>
                <Button>{t("done")}</Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          <ActionForm
            action={async (form) => {
              const result = await action(form);
              if (result?.password) setPassword(result.password);
              else if (!result?.error) change(false);
              return result;
            }}
          >
            <FormField label={tAuth("email")}>
              <Input name="email" type="email" autoComplete="off" required />
            </FormField>
            <FormField label={t("name")} optional>
              <Input name="fullName" autoComplete="off" />
            </FormField>
            <FormField label={t("phone")} hint={t("phoneHint")} optional>
              <Input name="phone" type="tel" autoComplete="off" />
            </FormField>
            {process.env.NEXT_PUBLIC_EMAIL_ENABLED === "true" ? (
              <RadioGroup name="mode" defaultValue="password" aria-label={t("howAccess")}>
                <Radio value="password" label={t("initial")} description={t("initialHint")} />
                <Radio value="invite" label={t("invite")} description={t("inviteHint")} />
              </RadioGroup>
            ) : (
              <>
                <input type="hidden" name="mode" value="password" />
                <p className="text-body-s text-text-muted">
                  {t("passwordInfo")}
                </p>
              </>
            )}
            {courses.length ? (
              <fieldset className="flex flex-col gap-100">
                <legend className="mb-100 text-label-m">{t("openCourses")}</legend>
                {courses.map((course) => (
                  <Checkbox key={course.id} name="course" value={course.id} label={course.title} />
                ))}
                <input type="hidden" name="term" value={JSON.stringify(term)} />
                <AccessTermPicker value={term} onChange={setTerm} />
              </fieldset>
            ) : null}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">{tCommon("cancel")}</Button>
              </DialogClose>
              <SubmitButton>{tCommon("add")}</SubmitButton>
            </DialogFooter>
          </ActionForm>
        )}
      </DialogContent>
    </Dialog>
  );
}
