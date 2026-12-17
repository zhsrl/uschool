"use client";

// FormField и Button asChild читают props дочернего элемента. Из серверного компонента он может прийти
// ленивой ссылкой, поэтому такие пары собираем здесь, на клиентской стороне.
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input, type InputProps } from "@/components/ui/input";
import { Textarea, type TextareaProps } from "@/components/ui/textarea";

type FieldProps = { label: string; hint?: string; optional?: boolean };

export function TextField({ label, hint, optional, ...input }: FieldProps & InputProps) {
  return (
    <FormField label={label} hint={hint} optional={optional}>
      <Input {...input} />
    </FormField>
  );
}

export function AreaField({ label, hint, optional, ...area }: FieldProps & TextareaProps) {
  return (
    <FormField label={label} hint={hint} optional={optional}>
      <Textarea {...area} />
    </FormField>
  );
}

export function LinkButton({
  href,
  children,
  variant = "secondary",
  size,
  direction,
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  size?: "s" | "m";
  direction?: "back" | "forward";
}) {
  return (
    <Button asChild variant={variant} size={size} iconEnd={direction === "forward" ? "arrow" : undefined}>
      <Link href={href}>
        {direction === "back" ? <ArrowLeft aria-hidden="true" className="size-250" /> : null}
        {children}
      </Link>
    </Button>
  );
}
