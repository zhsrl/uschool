import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Certificate } from "@/components/app/certificate/certificate";
import { PrintButton } from "@/components/app/certificate/print-button";
import { Alert } from "@/components/ui/alert";
import type { Language } from "@/lib/languages";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Certificate");
  return { title: t("title"), robots: { index: false } };
}

type Row = {
  school_slug: string;
  school_name: string;
  has_pro: boolean;
  logo_url: string | null;
  student_name: string;
  course_title: string;
  language: Language;
  director_name: string;
  issued_at: string;
};

/** Публичная страница из QR-кода: вход не нужен. */
export default async function CertificatePage({ params }: PageProps<"/[school]/certificate/[id]">) {
  const { school: slug, id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_certificate", { p_id: id }).maybeSingle<Row>();
  if (error) throw new Error(error.message);
  if (!data || data.school_slug !== slug) notFound();
  const t = await getTranslations("Certificate");
  const request = await headers();
  const host = request.get("x-forwarded-host") ?? request.get("host");
  const protocol = request.get("x-forwarded-proto") ?? "http";

  return (
    <main data-certificate-print className="mx-auto flex w-full flex-col gap-150 p-150">
      <Alert tone="success" title={t("genuine", { school: data.school_name })} />
      <div className="overflow-hidden rounded-200">
        <Certificate
          data={{
            studentName: data.student_name,
            courseTitle: data.course_title,
            language: data.language,
            director: data.director_name,
            issuedAt: data.issued_at,
            school: { name: data.school_name, has_pro: data.has_pro, logo_url: data.logo_url },
            verifyUrl: `${protocol}://${host}/${slug}/certificate/${id}`,
          }}
        />
      </div>
      <div className="flex justify-end">
        <PrintButton />
      </div>
    </main>
  );
}
