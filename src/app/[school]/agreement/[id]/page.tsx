import { getLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LinkButton } from "@/components/app/fields";
import { PrintButton } from "@/components/app/certificate/print-button";
import { can } from "@/lib/permissions";
import { formatDay } from "@/lib/schedule";
import { requireMember } from "@/lib/tenant";
import "./agreement.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Agreement");
  return { title: t("title"), robots: { index: false } };
}

type Row = { course_id: string | null; course_title: string; student_name: string; version: number; body: string; accepted_at: string };

/** Принятый договор. RLS отдаёт его только самому студенту и админу школы. */
export default async function AgreementPage({ params }: PageProps<"/[school]/agreement/[id]">) {
  const { school: slug, id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const { school, supabase, membership } = await requireMember(slug, `/${slug}/agreement/${id}`);
  const { data, error } = await supabase
    .from("agreement_acceptances")
    .select("course_id, course_title, student_name, version, body, accepted_at")
    .eq("id", id)
    .eq("school_id", school.id)
    .maybeSingle<Row>();
  if (error) throw new Error(error.message);
  if (!data) notFound();
  const t = await getTranslations("Agreement");
  const tAuth = await getTranslations("Auth");
  const locale = await getLocale();
  const back = data.course_id
    ? `/${slug}/${can(membership, "content") ? "admin/courses" : "courses"}/${data.course_id}`
    : `/${slug}`;

  return (
    <main data-agreement className="mx-auto flex w-full max-w-container-100 flex-col gap-200 p-150">
      <article className="flex flex-col gap-200 rounded-400 bg-island p-250 print:p-0">
        <h1 className="text-heading-s wrap-break-word">{t("heading", { course: data.course_title })}</h1>
        <p className="text-body-m wrap-break-word whitespace-pre-wrap">{data.body}</p>
        <p className="text-body-s text-text-muted">
          {t("signed", { name: data.student_name, date: formatDay(data.accepted_at, locale), school: school.name, version: data.version })}
        </p>
      </article>
      <div className="flex flex-wrap justify-between gap-150 print:hidden">
        <LinkButton href={back} direction="back">
          {tAuth("back")}
        </LinkButton>
        <PrintButton />
      </div>
    </main>
  );
}
