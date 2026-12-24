import { getTranslations } from "next-intl/server";
import { SchoolLogo } from "@/components/app/logo";
import { StudentActions } from "@/components/app/student-actions";
import { AppHeader } from "@/components/ui/app-header";
import { adminHome } from "@/lib/permissions";
import { getViewer } from "@/lib/tenant";

export default async function StudentLayout({ children, params }: LayoutProps<"/[school]">) {
  const { school: slug } = await params;
  // Доступ проверяет каждая страница (requireMember с путём возврата). Редирект отсюда потерял бы этот путь.
  const { school, membership } = await getViewer(slug);
  if (!membership) return children;
  const t = await getTranslations("Courses");

  return (
    <div className="mx-auto flex w-full max-w-container-100 flex-col gap-150 p-150">
      <AppHeader
        brand={<SchoolLogo school={school} />}
        brandLabel={t("brandLabel", { school: school.name })}
        homeHref={`/${slug}/courses`}
        actions={<StudentActions slug={slug} adminHref={membership.role === "student" ? null : adminHome(slug, membership)} />}
        // Одна строка: узкий экран уменьшает логотип, а не переносит кнопку меню.
        className="flex-nowrap"
      />
      <main className="flex flex-col gap-150">{children}</main>
    </div>
  );
}
