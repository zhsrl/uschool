"use client";

import { useTranslations } from "next-intl";
import { CirclePause, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StudentAvatar } from "@/components/app/student-avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type StudentRow = {
  id: string;
  name: string;
  email: string;
  streams: string[];
  courses: number;
  lastTitle: string | null;
  lastAt: string | null;
  active: boolean;
};

/** Таблица студентов с поиском по имени и почте. */
export function StudentsTable({ slug, rows }: { slug: string; rows: StudentRow[] }) {
  const t = useTranslations("StudentsTable");
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = needle ? rows.filter((row) => `${row.name} ${row.email}`.toLowerCase().includes(needle)) : rows;

  return (
    <div className="flex flex-col gap-150">
      <Input
        type="search"
        iconStart={<Search />}
        clearable
        placeholder={t("searchPlaceholder")}
        aria-label={t("searchLabel")}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {shown.length ? (
        <Table label={t("label")}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("student")}</TableHead>
              <TableHead>{t("streams")}</TableHead>
              <TableHead numeric>{t("courses")}</TableHead>
              <TableHead>{t("last")}</TableHead>
              <TableHead>{t("status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Link href={`/${slug}/admin/students/${row.id}`} className="flex items-center gap-150">
                    <StudentAvatar name={row.name} />
                    <span className="min-w-0">
                      <span className="block">{row.name || row.email}</span>
                      {row.name ? <span className="block text-body-s text-text-muted">{row.email}</span> : null}
                    </span>
                  </Link>
                </TableCell>
                <TableCell>{row.streams.join(", ") || "—"}</TableCell>
                <TableCell numeric>{row.courses}</TableCell>
                <TableCell>
                  {row.lastAt ? (
                    <>
                      {row.lastTitle}
                      <div className="text-body-s text-text-muted">{row.lastAt}</div>
                    </>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>
                  <Badge tone={row.active ? "success" : "warning"} icon={row.active ? undefined : <CirclePause />}>{row.active ? t("active") : t("suspended")}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState size="s" title={t("notFound")} description={t("notFoundHint")} icon={<Search />} />
      )}
    </div>
  );
}
