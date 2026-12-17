"use client";

import { createContext, useContext, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, type ButtonProps } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/types";

const Pending = createContext(false);

/** Форма над серверным действием: при ошибке введённое не стирается. */
export function ActionForm({
  action,
  children,
  resetOnSuccess = false,
  className = "flex flex-col gap-200",
}: {
  action: (form: FormData) => Promise<ActionResult>;
  children: ReactNode;
  resetOnSuccess?: boolean;
  className?: string;
}) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(undefined);
    start(async () => {
      const result = await action(data);
      if (result?.error) return setError(result.error);
      if (result?.message) toast({ title: result.message, variant: "success" });
      if (resetOnSuccess) form.reset();
    });
  }

  return (
    // method="post": если JS ещё не загрузился, пароль не уедет в адресную строку
    <form method="post" onSubmit={submit} className={className}>
      <Pending.Provider value={pending}>{children}</Pending.Provider>
      {error ? <Alert tone="error" title={error} /> : null}
    </form>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  className,
}: {
  children: ReactNode;
  variant?: Exclude<ButtonProps["variant"], "accent">;
  /** Классы обёртки: grid — растянуть кнопку на её ширину (футер диалога на телефоне). */
  className?: string;
}) {
  const pending = useContext(Pending);
  return (
    <div className={className}>
      <Button type="submit" variant={variant} loading={pending}>
        {children}
      </Button>
    </div>
  );
}
