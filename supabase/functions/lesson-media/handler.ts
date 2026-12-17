import { currentUser, type Deps, json, UUID } from "../_shared/http.ts";
import { youtubeId } from "../_shared/youtube.ts";

const VIDEO_TTL = 3 * 60 * 60; // плеер догружает файл по частям, ссылка должна пережить просмотр
const FILE_TTL = 60;

// Подпись для внешнего CDN: HMAC-SHA256 от "путь\nсрок". CDN должен проверять token и expires.
async function cdnUrl(base: string, key: string, path: string): Promise<string> {
  const expires = Math.floor(Date.now() / 1000) + VIDEO_TTL;
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(`${path}\n${expires}`));
  const token = [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `${base.replace(/\/$/, "")}/${encoded}?expires=${expires}&token=${token}`;
}

export async function lessonMedia(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const { userClient, adminClient, env } = deps;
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
      .select("video_url, video_storage_path")
      .eq("lesson_id", id)
      .maybeSingle();
    if (!source) return json({ error: "В уроке пока нет видео" }, 404);

    if (lesson.video_provider === "youtube") {
      const videoId = youtubeId(source.video_url ?? "");
      return videoId ? json({ provider: "youtube", youtubeId: videoId }) : json({ error: "Некорректная ссылка YouTube" }, 422);
    }
    if (lesson.video_provider === "external") return json({ provider: "file", url: source.video_url });

    const base = env("VIDEO_CDN_BASE_URL");
    const key = env("VIDEO_CDN_SIGNING_KEY");
    if (base && key) return json({ provider: "file", url: await cdnUrl(base, key, source.video_storage_path) });
    const { data, error } = await adminClient.storage.from("lesson-videos").createSignedUrl(source.video_storage_path, VIDEO_TTL);
    if (error) return json({ error: "Видео не найдено в хранилище" }, 404);
    return json({ provider: "file", url: data.signedUrl });
  }

  return json({ error: "Некорректный запрос" }, 400);
}
