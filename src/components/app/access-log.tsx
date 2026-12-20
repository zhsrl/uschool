"use client";

import { useLocale, useTranslations } from "next-intl";
import { History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Locale } from "@/i18n/config";
import { formatDay, formatOpening } from "@/lib/schedule";

export type AccessEvent = {
  id: string;
  at: string;
  name: string;
  email: string;
  title: string;
  action: "grant" | "extend" | "revoke";
  source: "manual" | "webhook" | "mcp";
  ref: string | null;
  expires_at: string | null;
};

/** Журнал: кто, когда и откуда выдал, продлил или отозвал доступ; номер внешнего заказа виден для сверки с оплатой. */
export function AccessLog({ events }: { events: AccessEvent[] }) {
  const t = useTranslations("AccessPage");
  const tTerm = useTranslations("AccessTerm");
  const locale = useLocale() as Locale;

  if (!events.length) return <EmptyState size="s" title={t("logEmptyTitle")} description={t("logEmptyText")} icon={<History />} />;
  return (
    <Table label={t("logLabel")}>
      <TableHeader>
        <TableRow>
          <TableHead>{t("when")}</TableHead>
          <TableHead>{t("student")}</TableHead>
          <TableHead>{t("target")}</TableHead>
          <TableHead>{t("action")}</TableHead>
          <TableHead>{t("sourceCol")}</TableHead>
          <TableHead>{t("order")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {events.map((event) => (
          <TableRow key={event.id}>
            <TableCell>{formatOpening(event.at, locale)}</TableCell>
            <TableCell>
              <span className="block">{event.name || event.email}</span>
              {event.name ? <span className="block text-body-s text-text-muted">{event.email}</span> : null}
            </TableCell>
            <TableCell>{event.title}</TableCell>
            <TableCell>
              <Badge tone={event.action === "revoke" ? "neutral" : "success"}>{t(`actionName.${event.action}`)}</Badge>
              {event.action !== "revoke" ? (
                <span className="block text-body-s text-text-muted">
                  {event.expires_at ? tTerm("until", { date: formatDay(event.expires_at, locale) }) : tTerm("foreverShort")}
                </span>
              ) : null}
            </TableCell>
            <TableCell>{t(`source.${event.source}`)}</TableCell>
            <TableCell>{event.ref ?? "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
