import { CirclePause } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { CopyCode } from "@/components/app/copy-code";
import { CopyLink } from "@/components/app/copy-link";
import { Crumbs } from "@/components/app/crumbs";
import { EmailChips } from "@/components/app/email-chips";
import { LinkButton, TextField } from "@/components/app/fields";
import { Section } from "@/components/app/section";
import { StudentAvatar } from "@/components/app/student-avatar";
import { AccessSource } from "@/components/app/access-source";
import { StreamCourses } from "@/components/app/stream-courses";
import { StreamMenu } from "@/components/app/stream-menu";
import { PageHeader } from "@/components/patterns/page-header";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { can } from "@/lib/permissions";
import { requirePermission } from "@/lib/tenant";
import type { Course, Membership } from "@/lib/types";
import { deleteStream, removeFromStream, saveStream, saveStreamEmails, setStreamCourses } from "../../actions";

const activeTab = "data-[state=active]:bg-primary data-[state=active]:text-on-primary";

export default async function StreamPage({ params }: PageProps<"/[school]/admin/streams/[streamId]">) {
  const { school: slug, streamId } = await params;
  const { school, supabase, membership } = await requirePermission(slug, "students");
  const { data: stream } = await supabase
    .from("streams")
    .select("id, name, code")
    .eq("school_id", school.id)
    .eq("id", streamId)
    .maybeSingle();
  if (!stream) notFound();
  const t = await getTranslations("Streams");
  const tCommon = await getTranslations("Common");

  const [courses, streamCourses, invites, members] = await Promise.all([
    supabase.from("courses").select("*").eq("school_id", school.id).order("sort_order"),
    supabase.from("stream_courses").select("course_id").eq("school_id", school.id).eq("stream_id", streamId),
    supabase.from("stream_invites").select("email, accepted_at").eq("school_id", school.id).eq("stream_id", streamId).order("email"),
    supabase.from("stream_members").select("user_id, expires_at, revoked_at").eq("school_id", school.id).eq("stream_id", streamId),
  ]);
  const error = courses.error ?? streamCourses.error ?? invites.error ?? members.error;
  if (error) throw new Error(error.message);
  const inviteRows = invites.data ?? [];
  const courseRows = streamCourses.data ?? [];
  const memberRows = members.data ?? [];

  const memberIds = memberRows.map((row) => row.user_id);
  const [memberships, profiles] = memberIds.length
    ? await Promise.all([
        supabase.from("school_memberships").select("*").eq("school_id", school.id).in("user_id", memberIds),
        supabase.from("profiles").select("id, email").in("id", memberIds),
      ])
    : [{ data: [] as Membership[] }, { data: [] as { id: string; email: string }[] }];
  const email = new Map((profiles.data ?? []).map((profile) => [profile.id, profile.email]));
  const students = ((memberships.data ?? []) as Membership[]).sort((a, b) =>
    (a.full_name || email.get(a.user_id) || "").localeCompare(b.full_name || email.get(b.user_id) || ""),
  );
  const open = new Set(courseRows.map((row) => row.course_id));
  const access = new Map(memberRows.map((row) => [row.user_id, { expires_at: row.expires_at, revoked_at: row.revoked_at }]));
  const registerUrl = `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/${slug}/register`;

  return (
    <>
      <Crumbs items={[{ label: t("title"), href: `/${slug}/admin/streams` }, { label: stream.name }]} />
      <PageHeader
        title={stream.name}
        actions={
          <>
            <LinkButton href={`/${slug}/admin/streams`} variant="ghost" direction="back">
              {tCommon("back")}
            </LinkButton>
            <StreamMenu name={stream.name} remove={deleteStream.bind(null, slug, streamId)} />
          </>
        }
        description={
          <span className="flex flex-col gap-050">
            <span className="inline-flex items-center gap-100">
              {t("code")} <CopyCode code={stream.code} />
            </span>
            <CopyLink url={registerUrl} label={t("copyRegister")} />
          </span>
        }
      />

      <Tabs defaultValue="students" className="flex flex-col gap-150">
        <TabsList aria-label={t("sections")} className="max-w-full self-start bg-island [&_.indicator]:bg-primary">
          <TabsTrigger value="students" count={students.length} className={activeTab}>{t("studentsTab")}</TabsTrigger>
          <TabsTrigger value="emails" count={inviteRows.length} className={activeTab}>Email</TabsTrigger>
          <TabsTrigger value="courses" count={open.size} className={activeTab}>{t("coursesTab")}</TabsTrigger>
          <TabsTrigger value="data" className={activeTab}>{t("dataTab")}</TabsTrigger>
        </TabsList>

        <TabsContent value="students">
          <Section title={t("members")} description={t("membersHint")}>
            {students.length ? (
              <ul className="flex flex-col gap-100">
                {students.map((student) => {
                  const name = student.full_name || email.get(student.user_id);
                  return (
                    <li key={student.user_id} className="flex flex-wrap items-center justify-between gap-150 rounded-300 bg-canvas p-150">
                      <Link href={`/${slug}/admin/students/${student.user_id}`} className="flex min-w-0 items-center gap-150">
                        <StudentAvatar name={student.full_name} />
                        <span className="min-w-0">
                          <span className="block truncate">{name}</span>
                          {student.full_name ? <span className="block truncate text-body-s text-text-muted">{email.get(student.user_id)}</span> : null}
                        </span>
                      </Link>
                      <span className="flex flex-wrap items-center gap-100">
                        {student.is_active ? null : <Badge tone="warning" icon={<CirclePause />}>{t("suspended")}</Badge>}
                        <AccessSource
                          slug={slug}
                          userId={student.user_id}
                          target={{ streamId }}
                          manage={can(membership, "access")}
                          title={t("accessInStream")}
                          row={access.get(student.user_id) ?? { expires_at: null, revoked_at: null }}
                          removal={{ name: name ?? t("thisStudent"), remove: removeFromStream.bind(null, slug, streamId, student.user_id) }}
                        />
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-body-m text-text-muted">{t("noMembers")}</p>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="emails">
          <Section
            title={t("emails")}
            description={t("emailsHint")}
          >
            <EmailChips
              initial={inviteRows.map((row) => row.email)}
              accepted={inviteRows.filter((row) => row.accepted_at).map((row) => row.email)}
              save={saveStreamEmails.bind(null, slug, streamId)}
            />
          </Section>
        </TabsContent>

        <TabsContent value="courses">
          <StreamCourses
            title={t("courses_title")}
            description={t("courses_hint")}
            emptyText={t("courses_empty")}
            removeLabel={t("courses_remove")}
            courses={((courses.data ?? []) as Course[]).map((course) => ({
              id: course.id,
              title: course.title,
              published: course.is_published,
              enrolled: open.has(course.id),
              cover: course.cover_url,
            }))}
            save={setStreamCourses.bind(null, slug, streamId)}
          />
        </TabsContent>

        <TabsContent value="data">
          <Section title={t("dataTab")}>
            <ActionForm action={saveStream.bind(null, slug, streamId)}>
              <TextField label={t("name")} name="name" defaultValue={stream.name} maxLength={120} required />
              <SubmitButton>{tCommon("save")}</SubmitButton>
            </ActionForm>
          </Section>
        </TabsContent>
      </Tabs>
    </>
  );
}
