import { currentUser, type Deps, json, UUID } from "../_shared/http.ts";
import {
  api,
  deleteVideo,
  embedUrl,
  encrypt,
  getVideo,
  KinescopeError,
  loadSettings,
  MAX_SIZE,
  type Settings,
  toStatus,
  tokens,
  UPLOADER,
} from "../_shared/kinescope.ts";

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const ID = /^[A-Za-z0-9-]{8,64}$/;
const NOT_CONFIGURED = "Kinescope не подключён: укажите токены и ID проекта в настройках школы.";

const hint = (token: string) => token.slice(-4);

/** Что видит админ: токены никогда, только пометка «сохранён» и последние символы. */
function view(settings: Settings | null, deps: Pick<Deps, "env">) {
  const base = deps.env("SUPABASE_URL")?.replace(/\/$/, "");
  return {
    projectId: settings?.project_id ?? null,
    uploadTokenHint: settings?.upload_token_hint ?? null,
    manageTokenHint: settings?.manage_token_hint ?? null,
    webhookUrl: settings && base ? `${base}/functions/v1/kinescope-webhook?s=${settings.webhook_secret}` : null,
    encryptionReady: Boolean(deps.env("KINESCOPE_ENCRYPTION_KEY")),
  };
}

export async function kinescopeAdmin(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const { userClient, adminClient } = deps;
  const user = await currentUser(deps);
  if (!user) return json({ error: "Требуется вход" }, 401);

  const schoolId = text(body.schoolId, 36);
  if (!UUID.test(schoolId)) return json({ error: "Не указана школа" }, 400);

  const { data: blocked, error: blockedError } = await userClient.rpc("is_school_blocked", { p_school: schoolId });
  if (blockedError) throw blockedError;
  if (blocked) return json({ error: "Школа приостановлена. Обратитесь в поддержку uschool." }, 403);

  const can = async (permission: "admin" | "content") => {
    const { data, error } = await userClient.rpc("has_permission", { p_school: schoolId, p_permission: permission });
    if (error) throw error;
    return data === true;
  };
  // «Курсы» работают с видео уроков; ключи и настройки Kinescope остаются у админа.
  const admin = await can("admin");
  const lessonAction = ["get", "init", "refresh", "remove"].includes(String(body.action));
  if (!admin && !(lessonAction && (await can("content")))) return json({ error: "Нет прав администратора этой школы" }, 403);

  switch (body.action) {
    case "get":
      return get(schoolId, admin, deps);
    case "save":
      return save(body, schoolId, deps);
    case "check":
      return check(schoolId, deps);
    case "projects":
      return projects(schoolId, deps);
    case "reveal":
      return reveal(body, schoolId, deps);
    case "webhook":
      return webhook(schoolId, deps);
    case "init":
      return init(body, schoolId, deps);
    case "refresh":
      return refresh(body, schoolId, deps);
    case "remove":
      return remove(body, schoolId, deps);
    default:
      return json({ error: "Неизвестное действие" }, 400);
  }
}

/** Строка настроек нужна уже при первом открытии: в ней адрес вебхука. */
async function ensure(schoolId: string, deps: Deps): Promise<Settings> {
  const existing = await loadSettings(deps.adminClient, schoolId);
  if (existing) return existing;
  const { data, error } = await deps.adminClient.from("school_kinescope").upsert({ school_id: schoolId }).select("*").single();
  if (error) throw error;
  return data;
}

/** Сотруднику нужно только знать, подключена ли загрузка: секрет вебхука и концы ключей видит админ. */
async function get(schoolId: string, admin: boolean, deps: Deps) {
  const full = view(await ensure(schoolId, deps), deps);
  return json(admin ? full : { ...full, uploadTokenHint: full.uploadTokenHint && "••••", manageTokenHint: null, webhookUrl: null });
}

async function save(body: Record<string, unknown>, schoolId: string, deps: Deps) {
  if (!deps.env("KINESCOPE_ENCRYPTION_KEY")) return json({ error: "Сервис не настроен: нет ключа шифрования" }, 503);
  await ensure(schoolId, deps);

  if (body.disconnect === true) {
    const { data, error } = await deps.adminClient
      .from("school_kinescope")
      .update({ project_id: null, upload_token: null, manage_token: null, upload_token_hint: null, manage_token_hint: null, updated_at: new Date().toISOString() })
      .eq("school_id", schoolId)
      .select("*")
      .single();
    if (error) throw error;
    return json(view(data, deps));
  }

  const patch: Record<string, string | null> = { updated_at: new Date().toISOString() };
  const projectId = text(body.projectId, 64);
  if (projectId) {
    if (!ID.test(projectId)) return json({ error: "Некорректный ID проекта" }, 400);
    patch.project_id = projectId;
  }
  // Пустое поле — «оставить как есть»: сохранённый токен обратно в форму не отдаётся.
  for (const [field, column] of [["uploadToken", "upload_token"], ["manageToken", "manage_token"]] as const) {
    const token = text(body[field], 64);
    if (!token) continue;
    if (!UUID.test(token)) return json({ error: "Токен Kinescope — это UUID из «Настройки → API-токены»" }, 400);
    patch[column] = await encrypt(token, deps.env);
    patch[`${column}_hint`] = hint(token);
  }

  const { data, error } = await deps.adminClient.from("school_kinescope").update(patch).eq("school_id", schoolId).select("*").single();
  if (error) throw error;
  return json(view(data, deps));
}

/** Проверяет токен чтения и проект; токен загрузки без создания видео проверить нельзя. */
async function check(schoolId: string, deps: Deps) {
  const settings = await loadSettings(deps.adminClient, schoolId);
  const { manage, upload } = await tokens(settings, deps.env);
  const problems: string[] = [];
  if (!settings?.project_id) problems.push("Не указан ID проекта");
  if (!upload) problems.push("Не сохранён токен загрузки");
  if (!manage) problems.push("Не сохранён токен чтения и удаления");
  if (manage && settings?.project_id) {
    try {
      await api(`/v1/projects/${encodeURIComponent(settings.project_id)}`, manage);
    } catch (error) {
      if (error instanceof KinescopeError && error.status === 401) problems.push("Kinescope не принял токен чтения и удаления");
      else if (error instanceof KinescopeError && error.status === 404) problems.push("Проект с таким ID не найден");
      else throw error;
    }
  }
  return json({ ok: problems.length === 0, problems });
}

/** Админ школы по кнопке-глазу смотрит свой сохранённый ключ: расшифровывается и отдаётся только ему. */
async function reveal(body: Record<string, unknown>, schoolId: string, deps: Deps) {
  const { manage, upload } = await tokens(await loadSettings(deps.adminClient, schoolId), deps.env);
  const token = body.which === "upload" ? upload : body.which === "manage" ? manage : null;
  if (!token) return json({ error: "Ключ не сохранён" }, 404);
  return json({ token });
}

/** Проекты аккаунта Kinescope школы: из них админ выбирает, куда складывать видео. */
async function projects(schoolId: string, deps: Deps) {
  const { manage } = await tokens(await loadSettings(deps.adminClient, schoolId), deps.env);
  if (!manage) return json({ error: "Сначала сохраните токен чтения и удаления" }, 409);
  try {
    const list = await api<{ id: string; name?: string }[]>("/v1/projects?per_page=100", manage);
    const items = (Array.isArray(list) ? list : []).filter((p) => ID.test(String(p.id))).map((p) => ({ id: p.id, name: String(p.name ?? p.id).slice(0, 120) }));
    return json({ projects: items });
  } catch (error) {
    if (error instanceof KinescopeError && [401, 403].includes(error.status)) return json({ error: "Kinescope не принял токен чтения и удаления" }, 502);
    console.error(error);
    return json({ error: "Не удалось получить проекты из Kinescope" }, 502);
  }
}

/** Подписывает вебхук Kinescope на статус видео. Повторный вызов второй вебхук не создаёт. */
async function webhook(schoolId: string, deps: Deps) {
  const settings = await ensure(schoolId, deps);
  const endpoint = view(settings, deps).webhookUrl;
  if (!endpoint) return json({ error: "Не удалось определить адрес вебхука" }, 500);
  const { manage } = await tokens(settings, deps.env);
  if (!manage) return json({ error: "Сначала сохраните токен чтения и удаления" }, 409);

  try {
    const existing = await api<{ endpoint?: string; events?: string[] }[]>("/v1/webhooks?per_page=100", manage).catch(() => []);
    if (Array.isArray(existing) && existing.some((hook) => hook.endpoint === endpoint)) return json({ created: false });
    await api("/v1/webhooks", manage, {
      method: "POST",
      body: JSON.stringify({ name: "uschool", endpoint, login: "", password: "", events: ["media.update.status"] }),
    });
  } catch (error) {
    if (error instanceof KinescopeError && [401, 403].includes(error.status)) {
      return json({ error: "У токена нет прав на вебхуки. Создайте токен с более широкими правами и сохраните его." }, 502);
    }
    console.error(error);
    return json({ error: "Kinescope не создал вебхук" }, 502);
  }
  return json({ created: true });
}

async function init(body: Record<string, unknown>, schoolId: string, deps: Deps) {
  const lessonId = text(body.lessonId, 36);
  if (!UUID.test(lessonId)) return json({ error: "Не указан урок" }, 400);
  const size = typeof body.size === "number" ? Math.floor(body.size) : 0;
  if (size < 1) return json({ error: "Файл пустой" }, 400);
  if (size > MAX_SIZE) return json({ error: "Файл больше 2 ГБ" }, 413);
  const filename = text(body.filename, 255) || "video";
  const mime = text(body.type, 100);
  if (mime && !mime.startsWith("video/")) return json({ error: "Нужен видеофайл" }, 400);

  const { data: lesson } = await deps.adminClient.from("lessons").select("id, title").eq("id", lessonId).eq("school_id", schoolId).maybeSingle();
  if (!lesson) return json({ error: "Урок не найден" }, 404);

  const settings = await loadSettings(deps.adminClient, schoolId);
  const { upload, manage } = await tokens(settings, deps.env);
  if (!settings?.project_id || !upload) return json({ error: NOT_CONFIGURED }, 409);

  let session: { id: string; endpoint: string };
  try {
    session = await api(
      "/v2/init",
      upload,
      { method: "POST", body: JSON.stringify({ type: "video", parent_id: settings.project_id, title: lesson.title, filename, filesize: size }) },
      UPLOADER,
    );
  } catch (error) {
    if (error instanceof KinescopeError && [401, 403].includes(error.status)) return json({ error: "Kinescope не принял токен загрузки" }, 502);
    if (error instanceof KinescopeError && error.status === 402) return json({ error: "В Kinescope исчерпан лимит тарифа" }, 402);
    console.error(error);
    return json({ error: "Не удалось начать загрузку в Kinescope" }, 502);
  }
  let endpoint: URL;
  try {
    endpoint = new URL(session.endpoint);
  } catch {
    return json({ error: "Kinescope вернул некорректный адрес загрузки" }, 502);
  }
  if (endpoint.protocol !== "https:" || !/(^|\.)kinescope\.io$/.test(endpoint.hostname) || !ID.test(session.id)) {
    return json({ error: "Kinescope вернул некорректный ответ" }, 502);
  }

  const { data: old } = await deps.adminClient.from("lesson_videos").select("kinescope_video_id").eq("lesson_id", lessonId).maybeSingle();

  // Ссылку плеера берём сразу, если Kinescope уже отдаёт видео; иначе её подставит refresh.
  let embed: string | null = null;
  if (manage) embed = await getVideo(session.id, manage).then(embedUrl, () => null);

  const { error } = await deps.adminClient.from("lesson_videos").upsert({
    lesson_id: lessonId,
    school_id: schoolId,
    video_url: null,
    kinescope_video_id: session.id,
    kinescope_embed_url: embed,
    kinescope_status: "uploading",
  });
  if (error) throw error;
  const { error: lessonError } = await deps.adminClient.from("lessons").update({ video_provider: "kinescope" }).eq("id", lessonId).eq("school_id", schoolId);
  if (lessonError) throw lessonError;

  // Прежнее видео больше не нужно.
  if (old?.kinescope_video_id && old.kinescope_video_id !== session.id && manage) await deleteVideo(old.kinescope_video_id, manage);

  return json({ videoId: session.id, endpoint: session.endpoint });
}

/** Сверяет статус с Kinescope: запасной путь, если вебхук не дошёл. */
async function refresh(body: Record<string, unknown>, schoolId: string, deps: Deps) {
  const lessonId = text(body.lessonId, 36);
  if (!UUID.test(lessonId)) return json({ error: "Не указан урок" }, 400);
  const { data: row } = await deps.adminClient
    .from("lesson_videos")
    .select("kinescope_video_id, kinescope_status, kinescope_embed_url")
    .eq("lesson_id", lessonId)
    .eq("school_id", schoolId)
    .maybeSingle();
  if (!row?.kinescope_video_id) return json({ error: "У урока нет видео Kinescope" }, 404);

  const { manage } = await tokens(await loadSettings(deps.adminClient, schoolId), deps.env);
  if (!manage) return json({ error: "Сохраните токен чтения и удаления в настройках Kinescope" }, 409);

  let video;
  try {
    video = await getVideo(row.kinescope_video_id, manage);
  } catch (error) {
    if (error instanceof KinescopeError && error.status === 404) {
      // Видео пропало в Kinescope: честно показываем ошибку, а не вечную «обработку».
      await deps.adminClient.from("lesson_videos").update({ kinescope_status: "error" }).eq("lesson_id", lessonId);
      return json({ status: "error" });
    }
    console.error(error);
    return json({ error: "Kinescope сейчас недоступен" }, 502);
  }
  const status = toStatus(video.status);
  const { error } = await deps.adminClient
    .from("lesson_videos")
    .update({ kinescope_status: status, kinescope_embed_url: embedUrl(video) ?? row.kinescope_embed_url })
    .eq("lesson_id", lessonId)
    .eq("school_id", schoolId);
  if (error) throw error;
  return json({ status });
}

/** Удаляет видео в аккаунте школы. Чужое видео удалить нельзя: токен принадлежит только этой школе. */
async function remove(body: Record<string, unknown>, schoolId: string, deps: Deps) {
  const ids = Array.isArray(body.videoIds) ? body.videoIds.filter((id): id is string => typeof id === "string" && ID.test(id)).slice(0, 200) : [];
  if (!ids.length) return json({ failed: 0 });
  const { manage } = await tokens(await loadSettings(deps.adminClient, schoolId), deps.env);
  if (!manage) return json({ failed: ids.length, skipped: true });
  let failed = 0;
  for (const id of ids) if (!(await deleteVideo(id, manage))) failed += 1;
  return json({ failed });
}
