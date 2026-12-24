import { getTranslations } from "next-intl/server";
import { Layers } from "lucide-react";
import Link from "next/link";
import { CopyCode } from "@/components/app/copy-code";
import { CreateDialog } from "@/components/app/create-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePermission } from "@/lib/tenant";
import { createStream } from "../actions";

export default async function StreamsPage({ params }: PageProps<"/[school]/admin/streams">) {
  const { school: slug } = await params;
  const { school, supabase } = await requirePermission(slug, "students");

  const [streams, members, courses] = await Promise.all([
    supabase.from("streams").select("id, name, code").eq("school_id", school.id).order("created_at"),
    supabase.from("stream_members").select("stream_id").eq("school_id", school.id),
    supabase.from("stream_courses").select("stream_id").eq("school_id", school.id),
  ]);
  const error = streams.error ?? members.error ?? courses.error;
  if (error) throw new Error(error.message);
  const list = streams.data ?? [];
  const t = await getTranslations("Streams");
  const count = (rows: { stream_id: string }[], id: string) => rows.filter((row) => row.stream_id === id).length;

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<CreateDialog trigger={t("new")} title={t("new")} submit={t("create")} action={createStream.bind(null, slug)} />}
      />
      {list.length ? (
        <ul className="flex flex-col gap-100">
          {list.map((stream) => (
            <li key={stream.id} className="flex flex-wrap items-center gap-150 rounded-300 bg-island p-150 transition duration-200 ease-100 hover:bg-sunken">
              <Link href={`/${slug}/admin/streams/${stream.id}`} className="flex min-w-0 flex-1 basis-overlay-100 items-center gap-150">
                <span aria-hidden="true" className="inline-flex size-600 shrink-0 items-center justify-center rounded-full bg-canvas text-text-muted">
                  <Layers className="size-300" />
                </span>
                <span className="flex min-w-0 flex-col gap-050">
                  <span className="truncate text-title-m">{stream.name}</span>
                  <span className="flex gap-150 text-body-s text-text-muted">
                    <span>{t("students", { count: count(members.data!, stream.id) })}</span>
                    <span>{t("courses", { count: count(courses.data!, stream.id) })}</span>
                  </span>
                </span>
              </Link>
              <CopyCode code={stream.code} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState size="s" title={t("emptyTitle")} description={t("emptyText")} icon={<Layers />} />
      )}
    </>
  );
}
