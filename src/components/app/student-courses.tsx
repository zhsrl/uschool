"use client";

import { useTranslations } from "next-intl";
import { BookOpen, FileText, Plus } from "lucide-react";
import Image from "next/image";
import { useState, useTransition } from "react";
import { grantCourses } from "@/app/[school]/admin/actions";
import { AccessSource } from "@/components/app/access-source";
import { AccessTermPicker, FOREVER } from "@/components/app/access-term";
import { DialogScroll } from "@/components/app/dialog-scroll";
import { Section } from "@/components/app/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { toast } from "@/components/ui/toast";
import { accessState, type AccessRow, type AccessTerm } from "@/lib/access";

export type StudentCourse = {
  id: string;
  title: string;
  published: boolean;
  cover?: string | null;
  /** Личное назначение: строка доступа или null, если курс лично не выдавали. */
  personal: AccessRow | null;
  /** Потоки студента, открывающие этот курс, и срок студента в каждом. */
  streams: { id: string; name: string; row: AccessRow }[];
};

/** Курсы студента карточками: у каждого источника доступа (личный, поток) свой срок, «Продлить» и «Отозвать». */
export function StudentCourses({
  slug,
  userId,
  courses,
  manage,
}: {
  slug: string;
  userId: string;
  courses: StudentCourse[];
  /** Выдавать, продлевать и отзывать доступ (раздел «Доступ»). */
  manage: boolean;
}) {
  const t = useTranslations("StudentCourses");
  const tCommon = useTranslations("Common");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [term, setTerm] = useState<AccessTerm>(FOREVER);
  const [pending, start] = useTransition();
  const opened = courses.filter((course) => course.personal || course.streams.length);
  // Выдать лично можно любой курс, где личного доступа нет или он отозван, даже если курс уже открыт потоком.
  const grantable = courses.filter((course) => !course.personal || accessState(course.personal) === "revoked");

  function change(next: boolean) {
    if (next) {
      setSelected(new Set());
      setTerm(FOREVER);
    }
    setOpen(next);
  }

  function toggle(id: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function submit() {
    start(async () => {
      const result = await grantCourses(slug, userId, [...selected], term);
      if (result?.error) toast({ title: result.error, variant: "error" });
      else {
        toast({ title: result?.message ?? tCommon("saved"), variant: "success" });
        setOpen(false);
      }
    });
  }

  return (
    <Section
      title={t("title")}
      description={t("description")}
      action={
        !manage ? undefined : <Dialog open={open} onOpenChange={change}>
          <DialogTrigger asChild>
            <IconButton variant="primary" label={t("add")} icon={<Plus />} tooltip={false} />
          </DialogTrigger>
          <DialogContent size="l" aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>{t("title")}</DialogTitle>
            </DialogHeader>
            <DialogScroll>
              <div className="flex flex-col gap-200">
                {grantable.length ? (
                  <ul className="grid gap-150 bp-200:grid-cols-2">
                    {grantable.map((course) => {
                      const on = selected.has(course.id);
                      return (
                        <li key={course.id}>
                          {/* Выбор показывает рамка, без чекбокса. */}
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            onClick={() => toggle(course.id, !on)}
                            className={`flex h-full w-full cursor-pointer flex-col gap-100 rounded-300 border-2 bg-canvas p-100 text-left transition duration-200 ease-100 ${
                              on ? "border-primary" : "border-transparent hover:border-text-subtle"
                            }`}
                          >
                            <span className="relative flex aspect-16/9 w-full items-center justify-center overflow-hidden rounded-200 bg-sunken text-text-muted">
                              {course.cover ? (
                                <Image src={course.cover} alt="" fill unoptimized className="object-cover" />
                              ) : (
                                <BookOpen aria-hidden="true" />
                              )}
                            </span>
                            <span className="flex flex-col items-start gap-050 px-050 pb-050">
                              <span className="text-title-m">{course.title}</span>
                              {course.streams.length ? (
                                <span className="text-body-s text-text-muted">
                                  {t("viaStreams", { count: course.streams.length, names: course.streams.map((s) => `«${s.name}»`).join(", ") })}
                                </span>
                              ) : null}
                              {course.published ? null : <Badge tone="warning" icon={<FileText />}>{t("draft")}</Badge>}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-body-m text-text-muted">{courses.length ? t("allGranted") : t("noCourses")}</p>
                )}
                {grantable.length ? <AccessTermPicker value={term} onChange={setTerm} /> : null}
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="secondary">{tCommon("close")}</Button>
                  </DialogClose>
                  <Button loading={pending} onClick={submit} disabled={!selected.size}>
                    {t("grant")}
                  </Button>
                </DialogFooter>
              </div>
            </DialogScroll>
          </DialogContent>
        </Dialog>
      }
    >
      {opened.length ? (
        <ul className="grid gap-150 bp-100:grid-cols-2 bp-300:grid-cols-3">
          {opened.map((course) => (
            // Карточка внутри острова: вложенный блок rounded-300 на bg-canvas, а не вторая Card.
            <li key={course.id} className="flex flex-col gap-100 rounded-300 bg-canvas p-100">
              <div className="relative flex aspect-16/9 items-center justify-center overflow-hidden rounded-200 bg-sunken text-text-muted">
                {course.cover ? <Image src={course.cover} alt="" fill unoptimized className="object-cover" /> : <BookOpen aria-hidden="true" />}
              </div>
              <div className="flex flex-col items-start gap-050 px-050">
                <h3 className="text-title-m">{course.title}</h3>
                {course.published ? null : <Badge tone="warning" icon={<FileText />}>{t("draft")}</Badge>}
              </div>
              <div className="flex flex-col gap-100 px-050 pb-050">
                {course.personal ? (
                  <AccessSource slug={slug} userId={userId} target={{ courseId: course.id }} title={t("personal")} row={course.personal} manage={manage} />
                ) : null}
                {course.streams.map((stream) => (
                  <AccessSource
                    key={stream.id}
                    slug={slug}
                    userId={userId}
                    target={{ streamId: stream.id }}
                    title={t("stream", { name: stream.name })}
                    row={stream.row}
                    manage={manage}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-m text-text-muted">{t("empty")}</p>
      )}
    </Section>
  );
}
