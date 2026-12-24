import { getTranslations } from "next-intl/server";
import { BookOpen, FileText } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { CreateDialog } from "@/components/app/create-dialog";
import { LanguageField } from "@/components/app/language-field";
import { PageHeader } from "@/components/patterns/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePermission } from "@/lib/tenant";
import type { Course } from "@/lib/types";
import { createItem } from "../actions";

export default async function AdminCoursesPage({ params }: PageProps<"/[school]/admin/courses">) {
  const { school: slug } = await params;
  const { school, supabase } = await requirePermission(slug, "content");
  const { data, error } = await supabase.from("courses").select("*").eq("school_id", school.id).order("sort_order");
  if (error) throw new Error(error.message);
  const courses = data as Course[];
  const t = await getTranslations("AdminCourse");
  const tNav = await getTranslations("Nav");

  return (
    <>
      <PageHeader
        title={tNav("courses")}
        description={t("coursesHint")}
        actions={
          <CreateDialog
            trigger={t("newCourse")}
            title={t("newCourse")}
            submit={t("createCourse")}
            action={createItem.bind(null, slug, "courses", null)}
          >
            <LanguageField />
          </CreateDialog>
        }
      />
      {courses.length ? (
        <ul className="grid gap-150 bp-100:grid-cols-2 bp-300:grid-cols-3">
          {courses.map((course) => (
            <li key={course.id}>
              <Card className="relative flex h-full flex-col gap-150 p-150 bp-200:p-150">
                {/* Без обложки — первая буква названия. */}
                <div aria-hidden="true" className="relative flex aspect-16/9 items-center justify-center overflow-hidden rounded-300 bg-sunken text-title-m text-text-muted">
                  {course.cover_url ? (
                    <Image src={course.cover_url} alt="" fill unoptimized className="object-cover" />
                  ) : (
                    Array.from(course.title)[0]?.toUpperCase()
                  )}
                </div>
                <div className="flex flex-col items-start gap-100">
                  <h2 className="text-title-m">
                    <Link href={`/${slug}/admin/courses/${course.id}`} className="after:absolute after:inset-0">
                      {course.title}
                    </Link>
                  </h2>
                  <Badge tone={course.is_published ? "success" : "neutral"} icon={course.is_published ? undefined : <FileText />}>{course.is_published ? t("published") : t("draft")}</Badge>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState size="s" title={t("noCourses")} description={t("noCoursesText")} icon={<BookOpen />} />
      )}
    </>
  );
}
