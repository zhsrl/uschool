import { currentUser, type Deps, json, UUID } from "../_shared/http.ts";
import { youtubeId } from "../_shared/youtube.ts";

const FILE_TTL = 60;

export async function lessonMedia(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const { userClient, adminClient } = deps;
  if (!(await currentUser(deps))) return json({ error: "Требуется вход" }, 401);
  const id = typeof body.id === "string" && UUID.test(body.id) ? body.id : null;
  if (!id) return json({ error: "Некорректный запрос" }, 400);

  if (body.kind === "attachment") {
    // Запрос от имени студента: RLS вернёт строку только при доступе к курсу.
    const { data: file } = await userClient.from("lesson_attachments").select("name, storage_path").eq("id", id).maybeSingle();
    if (!file?.storage_path) return json({ error: "Файл недоступен" }, 404);
    const { data, error } = await adminClient.storage
      .from("lesson-files")
      .createSignedUrl(file.storage_path, FILE_TTL, { download: file.name });
    if (error) return json({ error: "Файл не найден в хранилище" }, 404);
    return json({ url: data.signedUrl });
  }

  if (body.kind === "video") {
    const { data: lesson } = await userClient.from("lessons").select("id, video_provider").eq("id", id).maybeSingle();
    if (!lesson) return json({ error: "Урок недоступен" }, 404);
    const { data: source } = await adminClient
      .from("lesson_videos")
      .select("video_url, kinescope_video_id, kinescope_embed_url, kinescope_status")
      .eq("lesson_id", id)
      .maybeSingle();
    if (!source) return json({ error: "В уроке пока нет видео" }, 404);

    if (lesson.video_provider === "youtube") {
      const videoId = youtubeId(source.video_url ?? "");
      return videoId ? json({ provider: "youtube", youtubeId: videoId }) : json({ error: "Некорректная ссылка YouTube" }, 422);
    }
    if (lesson.video_provider === "kinescope") {
      if (source.kinescope_status === "error") return json({ error: "Видео не удалось обработать. Загрузите его заново." }, 422);
      if (source.kinescope_status !== "ready") return json({ error: "Видео ещё обрабатывается. Попробуйте через несколько минут." }, 409);
      if (!source.kinescope_embed_url) return json({ error: "Видео пока недоступно" }, 409);
      return json({ provider: "kinescope", embedUrl: source.kinescope_embed_url });
    }
  }

  return json({ error: "Некорректный запрос" }, 400);
}
