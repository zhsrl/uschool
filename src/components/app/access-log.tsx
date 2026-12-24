"use client";

import { useLocale, useTranslations } from "next-intl";
import { History, Search } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Locale } from "@/i18n/config";
import { formatDay, formatOpening, toFields } from "@/lib/schedule";

export type AccessEvent = {
  id: string;
  at: string;
  name: string;
  email: string;
  /** Курс или поток, о котором запись. */
  targetId: string;
  kind: "course" | "stream";
  title: string;
  action: "grant" | "extend" | "revoke";
  source: "manual" | "webhook" | "mcp";
  ref: string | null;
  expires_at: string | null;
};

const ALL = "all";

/** Журнал: кто, когда и откуда выдал, продлил или отозвал доступ; номер внешнего заказа виден для сверки с оплатой. Фильтры: курс или поток, источник, период по дням школы. */
export function AccessLog({ events }: { events: AccessEvent[] }) {
  const t = useTranslations("AccessPage");
  const tTerm = useTranslations("AccessTerm");
  const locale = useLocale() as Locale;
  const [target, setTarget] = useState(ALL);
  const [source, setSource] = useState(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  if (!events.length) return <EmptyState size="s" title={t("logEmptyTitle")} description={t("logEmptyText")} icon={<History />} />;
  // В списке только то, что встречается в журнале; сначала курсы, затем потоки.
  const targets = [...new Map(events.filter((e) => e.title).map((e) => [e.targetId, e])).values()].sort(
    (a, b) => a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title),
  );
  const shown = events.filter((event) => {
    if (target !== ALL && event.targetId !== target) return false;
    if (source !== ALL && event.source !== source) return false;
    const day = toFields(event.at).date;
    return (!from || day >= from) && (!to || day <= to);
  });

  const table = (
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
        {shown.map((event) => (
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

  return (
    <div className="flex flex-col gap-150">
      <div className="grid grid-cols-2 gap-100 bp-300:grid-cols-4">
        <div className="col-span-2 min-w-0 bp-300:col-span-1">
          <FormField label={t("filterTarget")}>
            <Select className="bg-island" value={target} onValueChange={setTarget}>
              <SelectItem value={ALL}>{t("allTargets")}</SelectItem>
              {targets.map((item) => (
                <SelectItem key={item.targetId} value={item.targetId}>
                  {item.kind === "stream" ? `${item.title} · ${t("kindStream")}` : item.title}
                </SelectItem>
              ))}
            </Select>
          </FormField>
        </div>
        <div className="col-span-2 min-w-0 bp-300:col-span-1">
          <FormField label={t("filterSource")}>
            <Select className="bg-island" value={source} onValueChange={setSource}>
              <SelectItem value={ALL}>{t("allSources")}</SelectItem>
              <SelectItem value="manual">{t("source.manual")}</SelectItem>
              <SelectItem value="webhook">{t("source.webhook")}</SelectItem>
              <SelectItem value="mcp">{t("source.mcp")}</SelectItem>
            </Select>
          </FormField>
        </div>
        <FormField label={t("dateFrom")}>
          <Input type="date" className="bg-island" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
        </FormField>
        <FormField label={t("dateTo")}>
          <Input type="date" className="bg-island" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
        </FormField>
      </div>
      {shown.length ? table : <EmptyState size="s" title={t("notFound")} description={t("logNotFoundHint")} icon={<Search />} />}
    </div>
  );
}
