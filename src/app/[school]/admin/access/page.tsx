import { getTranslations } from "next-intl/server";
import { AccessLog, type AccessEvent } from "@/components/app/access-log";
import { AccessTable, type AccessEntry } from "@/components/app/access-table";
import { ApiKeys, type ApiKey } from "@/components/app/api-keys";
import { PageHeader } from "@/components/patterns/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { can } from "@/lib/permissions";
import { requirePermission } from "@/lib/tenant";

const activeTab = "data-[state=active]:bg-primary data-[state=active]:text-on-primary";
type Source = "manual" | "webhook" | "mcp";

export default async function AccessPage({ params }: PageProps<"/[school]/admin/access">) {
  const { school: slug } = await params;
  const { school, supabase, membership } = await requirePermission(slug, "access");
  const t = await getTranslations("AccessPage");

  const [enrollments, members, courses, streams, memberships, events, keys] = await Promise.all([
    supabase.from("course_enrollments").select("user_id, course_id, expires_at, revoked_at, source").eq("school_id", school.id),
    supabase.from("stream_members").select("user_id, stream_id, expires_at, revoked_at, source").eq("school_id", school.id),
    supabase.from("courses").select("id, title").eq("school_id", school.id),
    supabase.from("streams").select("id, name").eq("school_id", school.id),
    supabase.from("school_memberships").select("user_id, full_name").eq("school_id", school.id).eq("role", "student"),
    supabase
      .from("access_events")
      .select("id, user_id, course_id, stream_id, action, source, external_ref, expires_at, created_at")
      .eq("school_id", school.id)
      .order("created_at", { ascending: false })
      .limit(300),
    // Колонки перечислены: хеш ключа админу не выдаётся, select * вернул бы отказ.
    supabase
      .from("school_api_keys")
      .select("id, name, source, key_hint, created_at, last_used_at, revoked_at")
      .eq("school_id", school.id)
      .order("created_at", { ascending: false }),
  ]);
  const error = enrollments.error ?? members.error ?? courses.error ?? streams.error ?? memberships.error ?? events.error ?? keys.error;
  if (error) throw new Error(error.message);

  const userIds = [...new Set([...(memberships.data ?? []).map((m) => m.user_id), ...(events.data ?? []).map((e) => e.user_id)])];
  const { data: profiles } = userIds.length ? await supabase.from("profiles").select("id, email").in("id", userIds) : { data: [] };
  const email = new Map((profiles ?? []).map((p) => [p.id, p.email as string]));
  const name = new Map((memberships.data ?? []).map((m) => [m.user_id, m.full_name as string]));
  const courseTitle = new Map((courses.data ?? []).map((c) => [c.id, c.title as string]));
  const streamName = new Map((streams.data ?? []).map((s) => [s.id, s.name as string]));

  const rows: AccessEntry[] = [
    ...(enrollments.data ?? []).map((e) => ({
      key: `c:${e.course_id}:${e.user_id}`,
      userId: e.user_id,
      kind: "course" as const,
      targetId: e.course_id,
      title: courseTitle.get(e.course_id) ?? "",
      source: e.source as Source,
      expires_at: e.expires_at,
      revoked_at: e.revoked_at,
    })),
    ...(members.data ?? []).map((m) => ({
      key: `s:${m.stream_id}:${m.user_id}`,
      userId: m.user_id,
      kind: "stream" as const,
      targetId: m.stream_id,
      title: streamName.get(m.stream_id) ?? "",
      source: m.source as Source,
      expires_at: m.expires_at,
      revoked_at: m.revoked_at,
    })),
  ]
    .map((row) => ({ ...row, name: name.get(row.userId) ?? "", email: email.get(row.userId) ?? "" }))
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email) || a.title.localeCompare(b.title));

  const log: AccessEvent[] = (events.data ?? []).map((e) => ({
    id: e.id,
    at: e.created_at,
    name: name.get(e.user_id) ?? "",
    email: email.get(e.user_id) ?? "",
    targetId: (e.course_id ?? e.stream_id) as string,
    kind: e.course_id ? ("course" as const) : ("stream" as const),
    title: (e.course_id ? courseTitle.get(e.course_id) : streamName.get(e.stream_id ?? "")) ?? "",
    action: e.action as AccessEvent["action"],
    source: e.source as Source,
    ref: e.external_ref,
    expires_at: e.expires_at,
  }));

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Tabs defaultValue="access" className="flex flex-col gap-150">
        <TabsList aria-label={t("sections")} className="max-w-full self-start bg-island [&_.indicator]:bg-primary">
          <TabsTrigger value="access" count={rows.length} className={activeTab}>{t("accessTab")}</TabsTrigger>
          <TabsTrigger value="log" className={activeTab}>{t("logTab")}</TabsTrigger>
          <TabsTrigger value="connect" className={activeTab}>{t("connectTab")}</TabsTrigger>
        </TabsList>
        <TabsContent value="access">
          <AccessTable slug={slug} rows={rows} studentLinks={can(membership, "students")} />
        </TabsContent>
        <TabsContent value="log">
          <AccessLog events={log} />
        </TabsContent>
        <TabsContent value="connect">
          <ApiKeys
            slug={slug}
            keys={(keys.data ?? []) as ApiKey[]}
            endpoint={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/access-webhook`}
            courses={(courses.data ?? []).map((c) => ({ id: c.id, title: c.title as string }))}
            streams={(streams.data ?? []).map((st) => ({ id: st.id, title: st.name as string }))}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
