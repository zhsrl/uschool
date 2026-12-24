"use client";

import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AccessActions, useAccessLabel } from "@/components/app/access-source";
import { StudentAvatar } from "@/components/app/student-avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { accessState, type AccessState } from "@/lib/access";

export type AccessSourceKind = "manual" | "webhook" | "mcp";

export type AccessEntry = {
  key: string;
  userId: string;
  name: string;
  email: string;
  /** Что открыто: курс (личное назначение) или поток. */
  kind: "course" | "stream";
  targetId: string;
  title: string;
  source: AccessSourceKind;
  expires_at: string | null;
  revoked_at: string | null;
};

const ALL = "all";

/** Студент в строке: ссылкой на карточку или просто текстом. */
function Student({ href, children }: { href: string | null; children: ReactNode }) {
  const className = "flex items-center gap-150";
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <span className={className}>{children}</span>
  );
}

/** Все доступы школы: поиск по студенту, фильтры по источнику и статусу, «Продлить» и «Отозвать» в строке. */
export function AccessTable({
  slug,
  rows,
  studentLinks,
}: {
  slug: string;
  rows: AccessEntry[];
  /** Карточка студента открывается только с разделом «Студенты». */
  studentLinks: boolean;
}) {
  const t = useTranslations("AccessPage");
  const label = useAccessLabel();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<string>(ALL);
  const [status, setStatus] = useState<string>(ALL);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = rows.filter((row) => {
    if (source !== ALL && row.source !== source) return false;
    if (status !== ALL && accessState(row) !== (status as AccessState)) return false;
    const text = `${row.name} ${row.email} ${row.title}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });

  return (
    <div className="flex flex-col gap-150">
      <div className="flex flex-col gap-100 bp-200:flex-row">
        <Input
          type="search"
          className="bg-island bp-200:flex-1"
          iconStart={<Search />}
          clearable
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchLabel")}
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Select className="bg-island bp-200:w-auto" value={source} onValueChange={setSource} aria-label={t("filterSource")}>
          <SelectItem value={ALL}>{t("allSources")}</SelectItem>
          <SelectItem value="manual">{t("source.manual")}</SelectItem>
          <SelectItem value="webhook">{t("source.webhook")}</SelectItem>
          <SelectItem value="mcp">{t("source.mcp")}</SelectItem>
        </Select>
        <Select className="bg-island bp-200:w-auto" value={status} onValueChange={setStatus} aria-label={t("filterStatus")}>
          <SelectItem value={ALL}>{t("allStatuses")}</SelectItem>
          <SelectItem value="active">{t("status.active")}</SelectItem>
          <SelectItem value="expired">{t("status.expired")}</SelectItem>
          <SelectItem value="revoked">{t("status.revoked")}</SelectItem>
        </Select>
      </div>
      {shown.length ? (
        <Table label={t("tableLabel")}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("student")}</TableHead>
              <TableHead>{t("target")}</TableHead>
              <TableHead>{t("sourceCol")}</TableHead>
              <TableHead>{t("term")}</TableHead>
              <TableHead>{t("actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((row) => {
              const text = label(row);
              return (
                <TableRow key={row.key}>
                  <TableCell>
                    <Student href={studentLinks ? `/${slug}/admin/students/${row.userId}` : null}>
                      <StudentAvatar name={row.name} />
                      <span className="min-w-0">
                        <span className="block">{row.name || row.email}</span>
                        {row.name ? <span className="block text-body-s text-text-muted">{row.email}</span> : null}
                      </span>
                    </Student>
                  </TableCell>
                  <TableCell>
                    <span className="block">{row.title}</span>
                    <span className="block text-body-s text-text-muted">{row.kind === "stream" ? t("kindStream") : t("kindCourse")}</span>
                  </TableCell>
                  <TableCell>{t(`source.${row.source}`)}</TableCell>
                  <TableCell>
                    <Badge tone={text.tone}>{text.text}</Badge>
                  </TableCell>
                  <TableCell>
                    <AccessActions
                      slug={slug}
                      userId={row.userId}
                      target={row.kind === "stream" ? { streamId: row.targetId } : { courseId: row.targetId }}
                      row={row}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        <EmptyState size="s" title={rows.length ? t("notFound") : t("emptyTitle")} description={rows.length ? t("notFoundHint") : t("emptyText")} icon={<Search />} />
      )}
    </div>
  );
}
