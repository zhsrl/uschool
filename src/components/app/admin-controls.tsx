"use client";

import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/types";

function report(result: ActionResult) {
  if (result?.error) toast({ title: result.error, variant: "error" });
  else if (result?.message) toast({ title: result.message, variant: "success" });
}

/** Переключатель, который применяется сразу. */
export function ActionSwitch({
  label,
  description,
  checked,
  action,
}: {
  label: string;
  description?: string;
  checked: boolean;
  action: (value: boolean) => Promise<ActionResult>;
}) {
  const [value, setValue] = useOptimistic(checked);
  const [, start] = useTransition();
  return (
    <Switch
      label={label}
      description={description}
      checked={value}
      onCheckedChange={(next) =>
        start(async () => {
          setValue(next);
          report(await action(next));
        })
      }
    />
  );
}

export function ConfirmButton({
  label,
  title,
  description,
  action,
  variant = "ghost",
  icon = <Trash2 />,
}: {
  label: string;
  title: string;
  description: ReactNode;
  action: () => Promise<ActionResult>;
  variant?: "ghost" | "secondary";
  icon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      label={label}
      title={title}
      description={description}
      action={action}
      trigger={
        <Button variant={variant} size="s" iconStart={icon}>
          {label}
        </Button>
      }
    />
  );
}

/** Подтверждение необратимого действия. Без trigger открывается снаружи: из пункта меню. */
export function ConfirmDialog({
  open,
  onOpenChange,
  trigger,
  label,
  title,
  description,
  action,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactNode;
  label: string;
  title: string;
  description: ReactNode;
  action: () => Promise<ActionResult>;
}) {
  const t = useTranslations("Common");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("cancel")}</Button>
          </DialogClose>
          <Button
            loading={pending}
            onClick={() =>
              start(async () => {
                const result = await action();
                report(result);
                if (!result?.error) onOpenChange(false);
              })
            }
          >
            {label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Начальный пароль школы: студент обязан сменить его при первом входе. */
export function PasswordNotice({ password, title }: { password: string; title?: string }) {
  const t = useTranslations("Manage");
  return (
    <Alert
      tone="warning"
      title={title ?? t("givePassword")}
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
      <code className="font-mono text-code-m">{password}</code>
    </Alert>
  );
}

export function ResetPasswordButton({
  action,
  label,
  noticeTitle,
}: {
  action: () => Promise<ActionResult>;
  label?: string;
  noticeTitle?: string;
}) {
  const t = useTranslations("Manage");
  const [password, setPassword] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col items-start gap-150">
      <Button
        variant="secondary"
        loading={pending}
        onClick={() =>
          start(async () => {
            const result = await action();
            report(result);
            setPassword(result?.password);
          })
        }
      >
        {label ?? t("reset")}
      </Button>
      {password ? <PasswordNotice password={password} title={noticeTitle} /> : null}
    </div>
  );
}
