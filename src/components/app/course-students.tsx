"use client";

import { useTranslations } from "next-intl";
import { Check, Plus, Search } from "lucide-react";
import { useState, useTransition } from "react";
import { grantAccess } from "@/app/[school]/admin/actions";
import { AccessSource } from "@/components/app/access-source";
import { AccessTermPicker, FOREVER } from "@/components/app/access-term";
import { DialogScroll } from "@/components/app/dialog-scroll";
import { LinkButton } from "@/components/app/fields";
import { StudentAvatar } from "@/components/app/student-avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { accessState, type AccessRow, type AccessTerm } from "@/lib/access";

export type CourseStudent = {
  id: string;
  name: string;
  email: string;
  note: string;
  /** Личное назначение курса: срок и отзыв; null — лично не выдавали. */
  personal: AccessRow | null;
  /** Потоки студента, открывающие этот курс, и его срок в каждом. */
  streams: { id: string; name: string; row: AccessRow }[];
};

/** Ищем по имени, фамилии и email: каждое слово запроса должно где-то встретиться, порядок не важен. */
function search(students: CourseStudent[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return students.filter((student) => {
    const text = `${student.name} ${student.email}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

function SearchField({ value, onChange, className }: { value: string; onChange: (value: string) => void; className?: string }) {
  const t = useTranslations("CourseStudents");
  return (
    <Input
      type="search"
      className={className}
      iconStart={<Search />}
      clearable
      aria-label={t("searchLabel")}
      placeholder={t("searchPlaceholder")}
      autoComplete="off"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function Row({
  student,
  surface = "bg-canvas",
  children,
}: {
  student: CourseStudent;
  /** bg-canvas внутри острова диалога, bg-island — прямо на странице. */
  surface?: "bg-canvas" | "bg-island";
  children: React.ReactNode;
}) {
  return (
    <li className={`flex flex-wrap items-center gap-150 rounded-300 p-150 ${surface}`}>
      <StudentAvatar name={student.name} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body-m">{student.name}</span>
        {student.note ? <span className="truncate text-body-s text-text-muted">{student.note}</span> : null}
      </span>
      {children}
    </li>
  );
}

/** В курсе — только те, кому он открыт; добавляют из диалога со всеми студентами школы. */
export function CourseStudents({
  slug,
  courseId,
  students,
  manage,
}: {
  slug: string;
  courseId: string;
  students: CourseStudent[];
  /** Выдавать, продлевать и отзывать доступ (раздел «Доступ»). */
  manage: boolean;
}) {
  const t = useTranslations("CourseStudents");
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string>();
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState<AccessTerm>(FOREVER);
  const enrolled = students.filter((student) => student.personal || student.streams.length);
  const [dialogQuery, setDialogQuery] = useState("");
  const found = search(enrolled, query);
  const candidates = search(students, dialogQuery);

  function add(userId: string) {
    setBusy(userId);
    start(async () => {
      const result = await grantAccess(slug, userId, { courseId }, term);
      if (result?.error) toast({ title: result.error, variant: "error" });
      else if (result?.message) toast({ title: result.message, variant: "success" });
    });
  }

  return (
    <div className="flex flex-col gap-150">
      <div className="flex items-center gap-100">
        {/* Поле лежит прямо на странице: bg-canvas слился бы с фоном. */}
        <SearchField className="bg-island" value={query} onChange={setQuery} />
        {manage ? (
        <Dialog
          onOpenChange={(open) => {
            if (open) setTerm(FOREVER);
            else setDialogQuery("");
          }}
        >
          <DialogTrigger asChild>
            <IconButton variant="primary" label={t("addToCourse")} icon={<Plus />} tooltip={false} />
          </DialogTrigger>
          <DialogContent aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>{t("addTitle")}</DialogTitle>
            </DialogHeader>
            <DialogScroll>
              <div className="flex flex-col gap-150">
                {students.length ? (
                  <>
                    <AccessTermPicker value={term} onChange={setTerm} />
                    <SearchField value={dialogQuery} onChange={setDialogQuery} />
                    {candidates.length ? (
                      <ul className="flex flex-col gap-100">
                        {candidates.map((student) => (
                          <Row key={student.id} student={student}>
                            {student.personal && accessState(student.personal) !== "revoked" ? (
                              <span className="flex size-500 shrink-0 items-center justify-center rounded-200 bg-success-subtle text-success">
                                <Check aria-hidden="true" className="size-250" />
                                <span className="sr-only">{t("already")}</span>
                              </span>
                            ) : (
                              <IconButton
                                variant="secondary"
                                label={t("add", { name: student.name })}
                                icon={<Plus />}
                                tooltip={false}
                                loading={pending && busy === student.id}
                                onClick={() => add(student.id)}
                              />
                            )}
                          </Row>
                        ))}
                      </ul>
                    ) : (
                      <p role="status" className="text-body-m text-text-muted">
                        {t("notFound")}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-body-m text-text-muted">{t("noStudents")}</p>
                    <div>
                      <LinkButton href={`/${slug}/admin/students`} direction="forward">
                        {t("toStudents")}
                      </LinkButton>
                    </div>
                  </>
                )}
              </div>
            </DialogScroll>
          </DialogContent>
        </Dialog>
        ) : null}
      </div>
      {found.length ? (
        <ul className="flex flex-col gap-100">
          {found.map((student) => (
            <Row key={student.id} student={student} surface="bg-island">
              {/* На телефоне доступ уходит под имя, иначе имя сжимается до одной буквы. */}
              <span className="flex w-full flex-col gap-100 bp-200:w-auto bp-200:items-end">
                {student.personal ? (
                  <AccessSource slug={slug} userId={student.id} target={{ courseId }} title={t("personal")} row={student.personal} manage={manage} />
                ) : null}
                {student.streams.map((stream) => (
                  <AccessSource
                    key={stream.id}
                    slug={slug}
                    userId={student.id}
                    target={{ streamId: stream.id }}
                    title={t("stream", { name: stream.name })}
                    row={stream.row}
                    manage={manage}
                  />
                ))}
              </span>
            </Row>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-body-m text-text-muted">
          {enrolled.length ? t("notFound") : t("empty")}
        </p>
      )}
    </div>
  );
}
