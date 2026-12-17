"use client";

import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardHeading, CardTitle } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";

/**
 * Остров с заголовком — повторяющийся блок админки.
 * С `collapsible` заголовок раскрывает и сворачивает содержимое (оно остаётся в DOM, поля не теряют ввод).
 */
export function Section({
  title,
  description,
  action,
  collapsible = false,
  defaultOpen = true,
  children,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const t = useTranslations("Common");
  const expanded = !collapsible || open;
  const toggle = () => setOpen((value) => !value);
  return (
    <Card>
      <CardHeader className={collapsible ? "flex-nowrap items-start" : undefined}>
        <CardHeading className={collapsible ? "min-w-0 flex-1" : undefined}>
          {collapsible ? (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={bodyId}
              onClick={toggle}
              className="flex w-full cursor-pointer flex-col gap-050 rounded-200 text-left"
            >
              <CardTitle as="h2">{title}</CardTitle>
              {description ? <span className="text-body-s text-text-muted">{description}</span> : null}
            </button>
          ) : (
            <>
              <CardTitle as="h2">{title}</CardTitle>
              {description ? <CardDescription>{description}</CardDescription> : null}
            </>
          )}
        </CardHeading>
        {action || collapsible ? (
          <CardAction className="flex shrink-0 items-center gap-100">
            {action}
            {collapsible ? (
              <IconButton
                label={t(expanded ? "collapse" : "expand", { title })}
                icon={<ChevronDown className={expanded ? "rotate-180" : undefined} />}
                aria-expanded={expanded}
                aria-controls={bodyId}
                tooltip={false}
                onClick={toggle}
              />
            ) : null}
          </CardAction>
        ) : null}
      </CardHeader>
      {/* Без содержимого остаётся один заголовок, без пустого отступа под ним. */}
      {children ? (
        <CardContent id={bodyId} hidden={!expanded} className="flex flex-col gap-200">
          {children}
        </CardContent>
      ) : null}
    </Card>
  );
}
