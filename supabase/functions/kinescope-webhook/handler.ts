import { type Deps, json } from "../_shared/http.ts";
import { embedUrl, getVideo, toStatus, tokens } from "../_shared/kinescope.ts";

const SECRET = /^[0-9a-f]{64}$/;

export async function kinescopeWebhook(raw: string, secret: string, deps: Pick<Deps, "adminClient" | "env">): Promise<Response> {
  // Неизвестный секрет и неизвестное видео отвечают одинаково: по ответу школу не перебрать.
  if (!SECRET.test(secret)) return json({ ok: true });
  const { adminClient, env } = deps;
  const { data: settings, error } = await adminClient.from("school_kinescope").select("*").eq("webhook_secret", secret).maybeSingle();
  if (error) throw error;
  if (!settings) return json({ ok: true });

  let event: { event?: string; data?: { id?: unknown; status?: unknown } };
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "Неверное тело" }, 400);
  }
  const id = event.data?.id;
  if (event.event !== "media.update.status" || typeof id !== "string") return json({ ok: true });

  const { data: row, error: rowError } = await adminClient
    .from("lesson_videos")
    .select("lesson_id, kinescope_embed_url")
    .eq("school_id", settings.school_id)
    .eq("kinescope_video_id", id)
    .maybeSingle();
  if (rowError) throw rowError;
  if (!row) return json({ ok: true });

  // Состояние берём у самого Kinescope, а не из тела: повторно присланное старое событие ничего не изменит.
  let status = toStatus(event.data?.status);
  let embed = row.kinescope_embed_url as string | null;
  const { manage } = await tokens(settings, env);
  if (manage) {
    try {
      const video = await getVideo(id, manage);
      status = toStatus(video.status);
      embed = embedUrl(video) ?? embed;
    } catch (cause) {
      console.error(cause);
    }
  }
  const { error: updateError } = await adminClient
    .from("lesson_videos")
    .update({ kinescope_status: status, kinescope_embed_url: embed })
    .eq("lesson_id", row.lesson_id)
    .eq("school_id", settings.school_id);
  if (updateError) throw updateError;
  return json({ ok: true });
}
