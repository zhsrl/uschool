"use client";

import { useTranslations } from "next-intl";
import { BookOpen, FileText, Plus, X } from "lucide-react";
import Image from "next/image";
import { useState, useTransition } from "react";
import { Section } from "@/components/app/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/types";

export type StreamCourse = { id: string; title: string; published: boolean; enrolled: boolean; cover?: string | null; streams?: string[] };

/** Курсы потока карточками; выбор меняют в диалоге и сохраняют одной кнопкой. */
export function StreamCourses({
  courses,
  save,
  title,
  description,
  emptyText,
  removeLabel,
}: {
  courses: StreamCourse[];
  save: (courseIds: string[]) => Promise<ActionResult>;
  title?: string;
  description?: string;
  emptyText?: string;
  /** Подпись крестика на карточке. */
  removeLabel?: string;
}) {
  const t = useTranslations("StudentCourses");
  const tCommon = useTranslations("Common");
  title ??= t("title");
  description ??= t("description");
  emptyText ??= t("empty");
  removeLabel ??= t("remove");
  // Доступ через поток здесь не снимают: им управляют на странице потока.
  const viaStreams = (names: string[]) => t("viaStreams", { count: names.length, names: names.map((name) => `«${name}»`).join(", ") });
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  // enrolled — назначен лично; opened добавляет к ним курсы из потоков.
  const enrolled = courses.filter((course) => course.enrolled);
  const opened = courses.filter((course) => course.enrolled || course.streams?.length);

  function change(next: boolean) {
    if (next) setSelected(new Set(enrolled.map((course) => course.id)));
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

  function remove(id: string) {
    start(async () => {
      const result = await save(enrolled.filter((course) => course.id !== id).map((course) => course.id));
      if (result?.error) toast({ title: result.error, variant: "error" });
      else toast({ title: result?.message ?? tCommon("saved"), variant: "success" });
    });
  }

  function submit() {
    start(async () => {
      const result = await save([...selected]);
      if (result?.error) toast({ title: result.error, variant: "error" });
      else {
        toast({ title: result?.message ?? tCommon("saved"), variant: "success" });
        setOpen(false);
      }
    });
  }

  return (
    <Section
      title={title}
      description={description}
      action={
        <Dialog open={open} onOpenChange={change}>
          <DialogTrigger asChild>
            <IconButton variant="primary" label={t("add")} icon={<Plus />} tooltip={false} />
          </DialogTrigger>
          <DialogContent size="l" aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
            </DialogHeader>
            {courses.length ? (
              <ul className="grid gap-150 bp-200:grid-cols-2">
                {courses.map((course) => {
                  const locked = Boolean(course.streams?.length);
                  const on = locked || selected.has(course.id);
                  return (
                    <li key={course.id}>
                      {/* Выбор показывает рамка, без чекбокса. */}
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        disabled={locked}
                        onClick={() => toggle(course.id, !on)}
                        className={`flex h-full w-full cursor-pointer flex-col gap-100 rounded-300 border-2 bg-canvas p-100 text-left transition duration-200 ease-100 disabled:cursor-not-allowed ${
                          locked ? "border-divider" : on ? "border-primary" : "border-transparent hover:border-text-subtle"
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
                          {course.streams?.length ? (
                            <span className="text-body-s text-text-muted">{t("already")} {viaStreams(course.streams)}</span>
                          ) : null}
                          {course.published ? null : <Badge tone="warning" icon={<FileText />}>{t("draft")}</Badge>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-body-m text-text-muted">{t("noCourses")}</p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">{tCommon("close")}</Button>
              </DialogClose>
              <Button loading={pending} onClick={submit} disabled={!courses.length}>
                {tCommon("save")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      }
    >
      {opened.length ? (
        <ul className="grid gap-150 bp-100:grid-cols-2 bp-300:grid-cols-3">
          {opened.map((course) => (
            // Карточка внутри острова: вложенный блок rounded-300 на bg-canvas, а не вторая Card.
            <li key={course.id} className="relative flex flex-col gap-100 rounded-300 bg-canvas p-100">
              {course.streams?.length ? null : (
                <IconButton
                  variant="secondary"
                  size="s"
                  label={`${removeLabel}: ${course.title}`}
                  icon={<X />}
                  disabled={pending}
                  onClick={() => remove(course.id)}
                  className="absolute top-200 right-200 z-10"
                />
              )}
              <div className="relative flex aspect-16/9 items-center justify-center overflow-hidden rounded-200 bg-sunken text-text-muted">
                {course.cover ? (
                  <Image src={course.cover} alt="" fill unoptimized className="object-cover" />
                ) : (
                  <BookOpen aria-hidden="true" />
                )}
              </div>
              <div className="flex flex-col items-start gap-050 px-050 pb-050">
                <h3 className="text-title-m">{course.title}</h3>
                {course.streams?.length ? <p className="text-body-s text-text-muted">{viaStreams(course.streams)}</p> : null}
                {course.published ? null : <Badge tone="warning" icon={<FileText />}>{t("draft")}</Badge>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-m text-text-muted">{emptyText}</p>
      )}
    </Section>
  );
}
