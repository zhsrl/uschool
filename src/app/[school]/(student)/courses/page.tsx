import { getTranslations } from "next-intl/server";
import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireMember } from "@/lib/tenant";
import type { Course } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Courses");
  return { title: t("title") };
}

export default async function CoursesPage({ params }: PageProps<"/[school]/courses">) {
  const { school: slug } = await params;
  const { school, supabase } = await requireMember(slug, `/${slug}/courses`);
  const t = await getTranslations("Courses");

  // Кабинет показывает только открытое этому человеку (назначения и курсы его потоков) и опубликованное, даже администратору.
  // Курсы с открытыми уроками и курсы с истёкшим сроком (их показываем закрытыми, отозванные скрыты).
  const { data: mine, error } = await supabase.rpc("my_courses", { p_school: school.id });
  if (error) throw new Error(error.message);
  const states = new Map((mine as { course_id: string; state: "active" | "expired" }[]).map((row) => [row.course_id, row.state]));
  const enrollments = [...states.keys()].map((course_id) => ({ course_id }));

  let courses: Course[] = [];
  if (enrollments.length) {
    const result = await supabase
      .from("courses")
      .select("*")
      .eq("school_id", school.id)
      .eq("is_published", true)
      .in("id", enrollments.map((e) => e.course_id))
      .order("sort_order");
    if (result.error) throw new Error(result.error.message);
    courses = result.data;
  }

  return (
    <>
      {school.promo_image_url ? (
        <div className="relative aspect-16/9 w-full overflow-hidden rounded-400 bg-island bp-200:aspect-3/1">
          <Image src={school.promo_image_url} alt="" fill unoptimized priority className="object-cover" />
        </div>
      ) : null}
      <PageHeader title={school.name} description={school.description || undefined} />

      {courses.length === 0 ? (
        <Card>
          <EmptyState
            title={t("emptyTitle")}
            description={t("emptyText")}
            icon={<BookOpen />}
          />
        </Card>
      ) : (
        <ul className="grid gap-150 bp-100:grid-cols-2 bp-300:grid-cols-3">
          {courses.map((course) => (
            <li key={course.id}>
              <Card className="relative flex h-full flex-col gap-150 p-150 bp-200:p-150">
                <div className="relative flex aspect-16/9 items-center justify-center overflow-hidden rounded-300 bg-sunken text-text-muted">
                  {course.cover_url ? (
                    <Image src={course.cover_url} alt="" fill unoptimized className="object-cover" />
                  ) : (
                    <BookOpen aria-hidden="true" />
                  )}
                </div>
                <div className="flex flex-col items-start gap-100">
                  <h2 className="text-title-m">
                    <Link href={`/${slug}/courses/${course.id}`} className="after:absolute after:inset-0">
                      {course.title}
                    </Link>
                  </h2>
                  {states.get(course.id) === "expired" ? (
                    <Badge tone="warning">{t("expiredBadge")}</Badge>
                  ) : (
                    <Badge tone="success">{t("available")}</Badge>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
