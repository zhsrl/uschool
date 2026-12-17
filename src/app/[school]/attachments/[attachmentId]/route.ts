import { redirect } from "next/navigation";
import { invoke } from "@/lib/functions";
import { requireMember } from "@/lib/tenant";

/** Скачивание файла урока: подписанная ссылка на минуту после проверки доступа. */
export async function GET(_request: Request, { params }: RouteContext<"/[school]/attachments/[attachmentId]">) {
  const { school: slug, attachmentId } = await params;
  const { supabase } = await requireMember(slug, `/${slug}/courses`);
  const result = await invoke<{ url: string }>(supabase, "lesson-media", { kind: "attachment", id: attachmentId });
  if ("error" in result) return new Response(result.error, { status: 404 });
  redirect(result.url);
}
