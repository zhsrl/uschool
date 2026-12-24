"use server";

// Каждое действие: право на раздел + фильтр по school_id. RLS проверяет то же самое в базе.
import { createHash, randomBytes } from "node:crypto";
import { serverMessage } from "@/lib/server-messages";
import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseColumns, parseEssay, parseGaps, parsePairs, parseQuiz, parseSentences, parseTrueFalse, parseWords, type ColumnsDraft, type EssayDraft, type GapsDraft, type TrueFalseDraft, type PairsDraft, type QuizDraft, type SentencesDraft, type WordsDraft, type ParseError } from "@/lib/exercise";
import { invoke } from "@/lib/functions";
import { isLanguage } from "@/lib/languages";
import { addSchoolMonths, endOfDay, toInstant } from "@/lib/schedule";
import type { AccessTarget, AccessTerm } from "@/lib/access";
import { PERMISSIONS, ROLE_PRESETS, type Need } from "@/lib/permissions";
import { requirePermission } from "@/lib/tenant";
import type { ActionResult, KinescopeSettings, KinescopeStatus, PlanUsage } from "@/lib/types";
import { youtubeId } from "../../../../supabase/functions/_shared/youtube";

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const failed = async (error: { message: string; code?: string } | null): Promise<ActionResult> => {
  if (!error) return;
  // US001 — отказ по тарифу: база уже даёт готовый текст для пользователя.
  if (error.code === "US001") return { error: await serverMessage(error.message) };
  console.error(error.message);
  return { error: (await msg())("saveFailed") };
};

const msg = () => getTranslations("AdminMsg");

async function context(slug: string, ...need: [Need, ...Need[]]) {
  const viewer = await requirePermission(slug, ...need);
  return { ...viewer, schoolId: viewer.school.id, done: () => revalidatePath(`/${slug}`, "layout") };
}

/** Ссылку на картинку принимаем только из папки своей школы в публичном бакете. */
function assetUrl(schoolId: string, path: string) {
  if (!path.startsWith(`${schoolId}/`) || path.includes("..")) throw new Error("Чужой путь к файлу");
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/school-assets/${path}`;
}

// ───── Тариф ─────

export async function createPlanPayment(slug: string, plan: "lite" | "pro", form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "admin");
  const result = await invoke<{ ok: true }>(supabase, "billing", {
    action: "create",
    schoolId,
    plan,
    term: field(form, "term"),
    phone: field(form, "phone"),
  });
  done();
  if ("error" in result) return { error: result.error };
  return { message: (await msg())("invoiceSent") };
}

/** Сверка неоплаченных счетов с Kaspi. Ошибку не показываем: следующая проверка повторит. */
export async function syncPlanPayments(slug: string): Promise<void> {
  const { supabase, schoolId, done } = await context(slug, "admin");
  await invoke(supabase, "billing", { action: "sync", schoolId });
  done();
}

// ───── Школа ─────

export async function saveSchool(slug: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "admin");
  const name = field(form, "name");
  if (!name) return { error: (await msg())("schoolName") };
  const { error } = await supabase.from("schools").update({ name, description: field(form, "description") }).eq("id", schoolId);
  if (error) return failed(error);
  done();
  return { message: (await msg())("schoolSaved") };
}

export type ImageTarget = { kind: "school" } | { kind: "logo" | "logo-short" | "logo-light" | "logo-short-light" } | { kind: "course" | "lesson"; id: string };

/** Колонка таблицы schools для каждой картинки школы. */
const SCHOOL_IMAGE = { school: "promo_image_url", logo: "logo_url", "logo-short": "logo_short_url", "logo-light": "logo_light_url", "logo-short-light": "logo_short_light_url" } as const;

export async function saveImage(slug: string, target: ImageTarget, path: string | null): Promise<ActionResult> {
  const { supabase, school, schoolId, done } = await context(slug, target.kind === "course" || target.kind === "lesson" ? "content" : "admin");
  const url = path ? assetUrl(schoolId, path) : null;

  // Адрес удаляемой картинки запоминаем до обновления строки, чтобы убрать и файл.
  let removed: string | null = null;
  if (!path) {
    if (target.kind !== "course" && target.kind !== "lesson") removed = school[SCHOOL_IMAGE[target.kind]];
    else {
      const table = target.kind === "course" ? "courses" : "lessons";
      const { data } = await supabase.from(table).select("cover_url").eq("id", target.id).eq("school_id", schoolId).maybeSingle();
      removed = data?.cover_url ?? null;
    }
  }

  const { error } =
    target.kind !== "course" && target.kind !== "lesson"
      ? await supabase
          .from("schools")
          .update({ [SCHOOL_IMAGE[target.kind]]: url })
          .eq("id", schoolId)
      : await supabase
          .from(target.kind === "course" ? "courses" : "lessons")
          .update({ cover_url: url })
          .eq("id", target.id)
          .eq("school_id", schoolId);
  if (error) return failed(error);
  const file = removed?.split("/school-assets/")[1];
  if (file?.startsWith(`${schoolId}/`)) await supabase.storage.from("school-assets").remove([file]);
  done();
}

// ───── Курсы, модули, уроки ─────

type Table = "courses" | "modules" | "lessons";
const PARENT = { courses: "school_id", modules: "course_id", lessons: "module_id", exercises: "lesson_id" } as const;

/** Аргументы из .bind() приходят из браузера: имя таблицы проверяем. */
function assertTable(table: keyof typeof PARENT) {
  if (!Object.hasOwn(PARENT, table)) throw new Error("Неизвестная таблица");
}

export async function createItem(slug: string, table: Table, parentId: string | null, form: FormData): Promise<ActionResult> {
  assertTable(table);
  const { supabase, schoolId, done } = await context(slug, "content");
  const title = field(form, "title");
  if (!title) return { error: (await msg())("enterTitle") };
  const parent = table === "courses" ? schoolId : parentId!;
  const language = field(form, "language");
  if (table === "courses" && !isLanguage(language)) return { error: (await msg())("chooseLanguage") };
  const { data: last } = await supabase
    .from(table)
    .select("sort_order")
    .eq(PARENT[table], parent)
    .order("sort_order", { ascending: false })
    .limit(1);
  const { data, error } = await supabase
    .from(table)
    .insert({ school_id: schoolId, [PARENT[table]]: parent, title, sort_order: (last?.[0]?.sort_order ?? 0) + 1, ...(table === "courses" && { language }) })
    .select("id")
    .single();
  if (error) return failed(error);
  done();
  if (table !== "modules") redirect(`/${slug}/admin/${table}/${data.id}`);
  return { message: (await msg())("moduleAdded") };
}

/** Новый порядок после перетаскивания: принимаем только полный список детей одного родителя. */
export async function reorderItems(slug: string, table: keyof typeof PARENT, parentId: string, ids: string[]): Promise<ActionResult> {
  assertTable(table);
  const { supabase, schoolId, done } = await context(slug, "content");
  const { data, error: readError } = await supabase.from(table).select("id").eq(PARENT[table], parentId).eq("school_id", schoolId);
  if (readError) return failed(readError);
  const own = new Set((data ?? []).map((row) => row.id as string));
  if (ids.length !== own.size || new Set(ids).size !== own.size || !ids.every((id) => own.has(id))) {
    return { error: (await msg())("listChanged") };
  }
  const results = await Promise.all(
    ids.map((id, i) => supabase.from(table).update({ sort_order: i + 1 }).eq("id", id).eq("school_id", schoolId)),
  );
  done();
  return failed(results.find((result) => result.error)?.error ?? null);
}

export async function saveCourse(slug: string, id: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "content");
  const title = field(form, "title");
  if (!title) return { error: (await msg())("enterTitle") };
  const language = field(form, "language");
  if (!isLanguage(language)) return { error: (await msg())("chooseLanguage") };
  // Ссылка «Продлить доступ»: пусто — у студента с истёкшим сроком будет окно «Обратитесь к администратору».
  const renewUrl = field(form, "renewUrl");
  if (renewUrl && (renewUrl.length > 500 || !/^https?:\/\/\S+$/i.test(renewUrl))) return { error: (await msg())("needUrl") };
  const { error } = await supabase
    .from("courses")
    .update({ title, language, is_published: form.get("published") === "on", renew_url: renewUrl || null })
    .eq("id", id)
    .eq("school_id", schoolId);
  if (error) return failed(error);
  done();
  return { message: (await msg())("courseSaved") };
}

export async function saveCertificate(slug: string, courseId: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "content");
  const enabled = form.get("enabled") === "on";
  const director = field(form, "director");
  if (enabled && !director) return { error: (await msg())("directorName") };
  const { error } = await supabase
    .from("courses")
    .update({ certificate_enabled: enabled, certificate_director: director })
    .eq("id", courseId)
    .eq("school_id", schoolId);
  if (error) return failed(error);
  // Тем, кто прошёл курс раньше, сертификат выдаётся сразу.
  const { data: issued, error: syncError } = enabled ? await supabase.rpc("sync_certificates", { p_course: courseId }) : { data: 0, error: null };
  if (syncError) return failed(syncError);
  done();
  if (!enabled) return { message: (await msg())("certificateOff") };
  return { message: issued ? (await msg())("certificatesIssued", { count: issued }) : (await msg())("saved") };
}

export async function reissueCertificate(slug: string, courseId: string, id: string): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "content");
  const { error } = await supabase.from("certificates").delete().eq("id", id).eq("course_id", courseId).eq("school_id", schoolId);
  if (error) return failed(error);
  const { data: issued, error: syncError } = await supabase.rpc("sync_certificates", { p_course: courseId });
  if (syncError) return failed(syncError);
  done();
  return { message: issued ? (await msg())("certificateReissued") : (await msg())("certificateRemoved") };
}

export async function saveAgreement(slug: string, courseId: string, form: FormData): Promise<ActionResult> {
  const { supabase, done } = await context(slug, "content");
  const enabled = form.get("enabled") === "on";
  const body = field(form, "body");
  if (enabled && !body) return { error: (await msg())("agreementText") };
  // Права на курс и тариф проверяет сама функция save_agreement.
  const { error } = await supabase.rpc("save_agreement", {
    p_course: courseId,
    p_enabled: enabled,
    p_body: body,
    p_scope: form.get("scope") === "all" ? "all" : "new",
  });
  if (error) return failed(error);
  done();
  return { message: (await msg())("agreementSaved") };
}

export async function saveModule(slug: string, id: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "content");
  const title = field(form, "title");
  if (!title) return { error: (await msg())("enterTitle") };
  const { error } = await supabase
    .from("modules")
    .update({ title, description: field(form, "description") })
    .eq("id", id)
    .eq("school_id", schoolId);
  if (error) return failed(error);
  done();
  return { message: (await msg())("moduleSaved") };
}

/** Из попапа на странице курса приходят только название и описание, из настроек урока — ещё и доступность. */
export async function saveLesson(slug: string, id: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "content");
  const title = field(form, "title");
  if (!title) return { error: (await msg())("enterTitle") };

  let availability = {};
  if (form.has("availability")) {
    const from = field(form, "availability") === "date" ? toInstant(field(form, "date"), field(form, "time")) : null;
    if (from && Number.isNaN(from.getTime())) return { error: (await msg())("openingDate") };
    availability = { is_published: form.get("published") === "on", available_from: from?.toISOString() ?? null };
  }

  const { error } = await supabase
    .from("lessons")
    .update({ title, description: field(form, "description"), ...availability })
    .eq("id", id)
    .eq("school_id", schoolId);
  if (error) return failed(error);
  done();
  return { message: (await msg())("lessonSaved") };
}

export async function deleteItem(slug: string, table: Table, id: string, backTo: string | null): Promise<ActionResult> {
  assertTable(table);
  const { supabase, schoolId, done } = await context(slug, "content");

  // Строки удалятся каскадом, а файлы в Storage — нет: сначала собираем уроки.
  let lessonIds = table === "lessons" ? [id] : [];
  if (table !== "lessons") {
    const modules =
      table === "modules" ? [{ id }] : ((await supabase.from("modules").select("id").eq("course_id", id)).data ?? []);
    if (modules.length) {
      const { data } = await supabase.from("lessons").select("id").in("module_id", modules.map((m) => m.id));
      lessonIds = (data ?? []).map((l) => l.id);
    }
  }
  const [files, videos] = lessonIds.length
    ? await Promise.all([
        supabase.from("lesson_attachments").select("storage_path").in("lesson_id", lessonIds),
        supabase.from("lesson_videos").select("kinescope_video_id").in("lesson_id", lessonIds),
      ])
    : [{ data: [] }, { data: [] }];

  const { error } = await supabase.from(table).delete().eq("id", id).eq("school_id", schoolId);
  if (error) return failed(error);

  const filePaths = (files.data ?? []).map((f) => f.storage_path).filter(Boolean) as string[];
  if (filePaths.length) await supabase.storage.from("lesson-files").remove(filePaths);
  await removeFromKinescope(supabase, schoolId, (videos.data ?? []).map((v) => v.kinescope_video_id));
  done();
  if (backTo) redirect(backTo);
}

// ───── Видео и файлы урока ─────

type Video = { provider: "none" } | { provider: "youtube"; url: string };

/** Удаляет видео из аккаунта Kinescope школы. Сбой не мешает действию админа: лишнее видео можно убрать в кабинете Kinescope. */
async function removeFromKinescope(supabase: Awaited<ReturnType<typeof context>>["supabase"], schoolId: string, ids: (string | null)[]) {
  const videoIds = ids.filter((id): id is string => Boolean(id));
  if (!videoIds.length) return;
  const result = await invoke<{ failed: number }>(supabase, "kinescope", { action: "remove", schoolId, videoIds });
  if ("error" in result || result.failed) console.error("Не все видео удалены из Kinescope");
}

async function replaceVideo(slug: string, lessonId: string, video: Video): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "content");
  const { data: old } = await supabase.from("lesson_videos").select("kinescope_video_id").eq("lesson_id", lessonId).maybeSingle();

  if (video.provider === "none") {
    const { error } = await supabase.from("lesson_videos").delete().eq("lesson_id", lessonId).eq("school_id", schoolId);
    if (error) return failed(error);
  } else {
    const { error } = await supabase.from("lesson_videos").upsert({
      lesson_id: lessonId,
      school_id: schoolId,
      video_url: video.url,
      kinescope_video_id: null,
      kinescope_embed_url: null,
      kinescope_status: null,
    });
    if (error) return failed(error);
  }

  const { error } = await supabase
    .from("lessons")
    .update({ video_provider: video.provider === "none" ? null : video.provider })
    .eq("id", lessonId)
    .eq("school_id", schoolId);
  if (error) return failed(error);

  await removeFromKinescope(supabase, schoolId, [old?.kinescope_video_id ?? null]);
  done();
  return { message: video.provider === "none" ? (await msg())("videoRemoved") : (await msg())("videoSaved") };
}

export async function saveVideoLink(slug: string, lessonId: string, form: FormData): Promise<ActionResult> {
  const url = field(form, "url");
  if (!url) return replaceVideo(slug, lessonId, { provider: "none" });
  if (!youtubeId(url)) return { error: (await msg())("notYoutube") };
  return replaceVideo(slug, lessonId, { provider: "youtube", url });
}

/** Убрать видео урока, каким бы ни был источник. */
export async function removeVideo(slug: string, lessonId: string): Promise<ActionResult> {
  return replaceVideo(slug, lessonId, { provider: "none" });
}

// ───── Kinescope ─────

export async function saveKinescope(slug: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "admin");
  const result = await invoke<KinescopeSettings>(supabase, "kinescope", {
    action: "save",
    schoolId,
    projectId: field(form, "projectId"),
    uploadToken: field(form, "uploadToken"),
    manageToken: field(form, "manageToken"),
  });
  if ("error" in result) return { error: result.error };
  done();
  return { message: (await getTranslations("Kinescope"))("saved") };
}

export async function disconnectKinescope(slug: string): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "admin");
  const result = await invoke<KinescopeSettings>(supabase, "kinescope", { action: "save", schoolId, disconnect: true });
  if ("error" in result) return { error: result.error };
  done();
  return { message: (await getTranslations("Kinescope"))("disconnected") };
}

export async function checkKinescope(slug: string): Promise<ActionResult> {
  const { supabase, schoolId } = await context(slug, "admin");
  const t = await getTranslations("Kinescope");
  const result = await invoke<{ ok: boolean; problems: string[] }>(supabase, "kinescope", { action: "check", schoolId });
  if ("error" in result) return { error: result.error };
  if (!result.ok) return { error: result.problems.join(". ") };
  return { message: t("works") };
}

export async function listKinescopeProjects(slug: string): Promise<{ error: string } | { projects: { id: string; name: string }[] }> {
  const { supabase, schoolId } = await context(slug, "admin");
  return invoke<{ projects: { id: string; name: string }[] }>(supabase, "kinescope", { action: "projects", schoolId });
}

export async function revealKinescopeKey(slug: string, which: "upload" | "manage"): Promise<{ error: string } | { token: string }> {
  const { supabase, schoolId } = await context(slug, "admin");
  return invoke<{ token: string }>(supabase, "kinescope", { action: "reveal", schoolId, which });
}

export async function createKinescopeWebhook(slug: string): Promise<ActionResult> {
  const { supabase, schoolId } = await context(slug, "admin");
  const t = await getTranslations("Kinescope");
  const result = await invoke<{ created: boolean }>(supabase, "kinescope", { action: "webhook", schoolId });
  if ("error" in result) return { error: result.error };
  return { message: t(result.created ? "webhookCreated" : "webhookExists") };
}

/** Открывает сессию загрузки в Kinescope. Токены остаются на сервере, браузеру уходит только адрес загрузки. */
export async function startVideoUpload(
  slug: string,
  lessonId: string,
  file: { name: string; size: number; type: string },
): Promise<{ error: string } | { endpoint: string }> {
  // Страницу здесь не обновляем: форма видео пересоздалась бы посреди загрузки и прервала бы её.
  // Страница обновится по окончании загрузки (router.refresh в форме).
  const { supabase, schoolId } = await context(slug, "content");
  const result = await invoke<{ endpoint: string }>(supabase, "kinescope", {
    action: "init",
    schoolId,
    lessonId,
    filename: file.name,
    size: file.size,
    type: file.type,
  });
  if ("error" in result) return result;
  return { endpoint: result.endpoint };
}

/** Сверяет статус видео с Kinescope: запасной путь, если вебхук не дошёл. */
export async function refreshVideo(slug: string, lessonId: string): Promise<{ error: string } | { status: KinescopeStatus }> {
  const { supabase, schoolId, done } = await context(slug, "content");
  const result = await invoke<{ status: KinescopeStatus }>(supabase, "kinescope", { action: "refresh", schoolId, lessonId });
  if ("error" in result) return result;
  if (result.status === "ready") done();
  return result;
}

const MATERIAL_KINDS = ["document", "video", "image", "other"] as const;

async function parseMaterial(form: FormData): Promise<{ error: string } | { name: string; url: string; kind: (typeof MATERIAL_KINDS)[number] }> {
  const name = field(form, "name");
  const url = field(form, "url");
  const kind = MATERIAL_KINDS.find((k) => k === field(form, "kind"));
  if (!name) return { error: (await msg())("enterTitle") };
  if (!kind) return { error: (await msg())("chooseKind") };
  let valid = false;
  try {
    valid = new URL(url).protocol === "https:";
  } catch {}
  if (!valid || url.length > 2000) return { error: (await msg())("needUrl") };
  return { name: name.slice(0, 255), url, kind };
}

export async function addMaterial(slug: string, lessonId: string, form: FormData): Promise<ActionResult> {
  const material = await parseMaterial(form);
  if ("error" in material) return material;
  const { supabase, schoolId, done } = await context(slug, "content");
  const { error } = await supabase.from("lesson_attachments").insert({ school_id: schoolId, lesson_id: lessonId, ...material });
  if (error) return failed(error);
  done();
  return { message: (await msg())("materialAdded") };
}

export async function updateMaterial(slug: string, id: string, form: FormData): Promise<ActionResult> {
  const material = await parseMaterial(form);
  if ("error" in material) return material;
  const { supabase, schoolId, done } = await context(slug, "content");
  // Старый загруженный файл при сохранении становится ссылкой: сам файл из хранилища убираем.
  const { data: old } = await supabase.from("lesson_attachments").select("storage_path").eq("id", id).eq("school_id", schoolId).single();
  if (!old) return { error: (await msg())("materialMissing") };
  const { error } = await supabase.from("lesson_attachments").update({ ...material, storage_path: null }).eq("id", id).eq("school_id", schoolId);
  if (error) return failed(error);
  if (old.storage_path) await supabase.storage.from("lesson-files").remove([old.storage_path]);
  done();
  return { message: (await msg())("materialSaved") };
}

export async function removeAttachment(slug: string, id: string): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "content");
  const { data } = await supabase.from("lesson_attachments").select("storage_path").eq("id", id).eq("school_id", schoolId).single();
  if (!data) return { error: (await msg())("materialMissing") };
  const { error } = await supabase.from("lesson_attachments").delete().eq("id", id).eq("school_id", schoolId);
  if (error) return failed(error);
  if (data.storage_path) await supabase.storage.from("lesson-files").remove([data.storage_path]);
  done();
}

// ───── Упражнения ─────

export async function saveQuiz(slug: string, lessonId: string, exerciseId: string | null, draft: QuizDraft) {
  return saveExercise(slug, lessonId, exerciseId, parseQuiz(draft));
}

export async function saveWords(slug: string, lessonId: string, exerciseId: string | null, draft: WordsDraft) {
  return saveExercise(slug, lessonId, exerciseId, parseWords(draft), "words");
}

export async function saveSentences(slug: string, lessonId: string, exerciseId: string | null, draft: SentencesDraft) {
  return saveExercise(slug, lessonId, exerciseId, parseSentences(draft), "sentences");
}

export async function saveColumns(slug: string, lessonId: string, exerciseId: string | null, draft: ColumnsDraft) {
  return saveExercise(slug, lessonId, exerciseId, parseColumns(draft), "columns");
}

export async function saveGaps(slug: string, lessonId: string, exerciseId: string | null, draft: GapsDraft) {
  return saveExercise(slug, lessonId, exerciseId, parseGaps(draft), "gaps");
}

export async function saveTrueFalse(slug: string, lessonId: string, exerciseId: string | null, draft: TrueFalseDraft) {
  return saveExercise(slug, lessonId, exerciseId, parseTrueFalse(draft), "truefalse");
}

export async function saveEssay(slug: string, lessonId: string, exerciseId: string | null, draft: EssayDraft) {
  return saveExercise(slug, lessonId, exerciseId, parseEssay(draft), "essay");
}

export async function savePairs(slug: string, lessonId: string, exerciseId: string | null, draft: PairsDraft) {
  return saveExercise(slug, lessonId, exerciseId, parsePairs(draft), "pairs");
}

/** Не экспортируется: снаружи доступны только действия выше с проверкой содержимого. */
async function saveExercise(
  slug: string,
  lessonId: string,
  exerciseId: string | null,
  parsed: { title: string; content: object } | { error: ParseError },
  type?: "words" | "sentences" | "pairs" | "columns" | "gaps" | "truefalse" | "essay",
): Promise<{ id: string } | { error: string }> {
  const { supabase, done } = await context(slug, "content");
  if ("error" in parsed) {
    const t = await getTranslations("ExerciseErrors");
    return { error: t(parsed.error.key, parsed.error.values) };
  }
  // Права и принадлежность урока школе проверяет RLS: функция работает под админом.
  const { data, error } = await supabase.rpc("save_exercise", {
    p_lesson: lessonId,
    p_exercise: exerciseId,
    p_title: parsed.title,
    p_content: parsed.content,
    ...(type ? { p_type: type } : {}),
  });
  if (error) return { error: (await failed(error))!.error! };
  done();
  return { id: data as string };
}

export async function deleteExercise(slug: string, id: string): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "content");
  const { error } = await supabase.from("exercises").delete().eq("id", id).eq("school_id", schoolId);
  if (error) return failed(error);
  done();
}

/** Удаляет сданную работу, чтобы студент мог пройти упражнение заново. */
export async function resetSubmission(slug: string, exerciseId: string, userId: string): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "content", "students");
  const { error } = await supabase
    .from("exercise_submissions")
    .delete()
    .eq("exercise_id", exerciseId)
    .eq("user_id", userId)
    .eq("school_id", schoolId);
  if (error) return failed(error);
  done();
}

/** Балл и комментарий преподавателя за сочинение. Право проверяет функция в базе. */
export async function gradeEssay(slug: string, exerciseId: string, userId: string, score: number, comment: string): Promise<ActionResult> {
  const { supabase, done } = await context(slug, "content", "students");
  const { data, error } = await supabase.rpc("grade_essay", { p_exercise: exerciseId, p_user: userId, p_score: score, p_comment: comment });
  if (error) return failed(error);
  if (!data) return { error: (await msg())("badGrade") };
  done();
}

// ───── Студенты ─────

type Added = { status: "created" | "invited" | "linked"; password?: string };

export async function addStudent(slug: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "students");
  // Срок доступа к выбранным курсам: форма отдаёт его JSON-строкой, пусто — бессрочно.
  let term: AccessTerm = { kind: "forever" };
  try {
    const raw = field(form, "term");
    if (raw) term = JSON.parse(raw) as AccessTerm;
  } catch {
    return { error: (await msg())("badTerm") };
  }
  const expiry = expiryOf(term);
  if ("bad" in expiry) return { error: (await msg())("badTerm") };
  const result = await invoke<Added>(supabase, "manage-students", {
    action: "add",
    schoolId,
    email: field(form, "email"),
    fullName: field(form, "fullName"),
    phone: field(form, "phone"),
    mode: field(form, "mode"),
    courseIds: form.getAll("course").map(String),
    expiresAt: expiry.value,
  });
  if ("error" in result) return result;
  done();
  const messages = {
    created: (await msg())("accountCreated"),
    invited: (await msg())("invited"),
    linked: (await msg())("linked"),
  };
  return { message: messages[result.status], password: result.password };
}

export async function resetStudentPassword(slug: string, userId: string): Promise<ActionResult> {
  const { supabase, schoolId } = await context(slug, "students");
  const result = await invoke<{ password: string }>(supabase, "manage-students", { action: "reset_password", schoolId, userId });
  return "error" in result ? result : { password: result.password };
}

export async function saveStudent(slug: string, userId: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "students");
  const { error } = await supabase
    .from("school_memberships")
    .update({ full_name: field(form, "fullName") })
    .eq("school_id", schoolId)
    .eq("user_id", userId);
  if (error) return failed(error);
  done();
  return { message: (await msg())("saved") };
}

export async function setStudentActive(slug: string, userId: string, active: boolean): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "students");
  const { error } = await supabase
    .from("school_memberships")
    .update({ is_active: active })
    .eq("school_id", schoolId)
    .eq("user_id", userId);
  if (error) return failed(error);
  done();
  return { message: active ? (await msg())("accessRestored") : (await msg())("accessSuspended") };
}

// ───── Доступ к курсам и потокам: срок, продление, отзыв ─────
// Всё идёт через функции базы grant_access / extend_access / revoke_access: они пишут срок и журнал.

/** Срок для выдачи: null — бессрочно. Месяцы и дата считаются в поясе школы, дата действует весь день. */
function expiryOf(term: AccessTerm): { value: string | null } | { bad: true } {
  if (term.kind === "forever") return { value: null };
  if (term.kind === "months") return { value: addSchoolMonths(new Date(), term.months).toISOString() };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(term.date)) return { bad: true };
  const at = endOfDay(term.date);
  return Number.isNaN(at.getTime()) || at <= new Date() ? { bad: true } : { value: at.toISOString() };
}

const targetArgs = (target: AccessTarget) => ("courseId" in target ? { p_course: target.courseId } : { p_stream: target.streamId });

/** Ошибки базы с готовым текстом (проверка срока, студента) показываем как есть, остальное — общим сообщением. */
async function accessFailed(error: { message: string; code?: string }): Promise<ActionResult> {
  if (error.code === "23514") return { error: await serverMessage(error.message) };
  return failed(error);
}

export async function grantAccess(slug: string, userId: string, target: AccessTarget, term: AccessTerm): Promise<ActionResult> {
  const { supabase, done } = await context(slug, "access");
  const expiry = expiryOf(term);
  if ("bad" in expiry) return { error: (await msg())("badTerm") };
  const { error } = await supabase.rpc("grant_access", { p_user: userId, ...targetArgs(target), p_expires_at: expiry.value });
  if (error) return accessFailed(error);
  done();
  return { message: (await msg())("accessGranted") };
}

/** Несколько курсов сразу с одним сроком: диалог «Добавить доступ». Останавливается на первой ошибке. */
export async function grantCourses(slug: string, userId: string, courseIds: string[], term: AccessTerm): Promise<ActionResult> {
  const { supabase, done } = await context(slug, "access");
  const expiry = expiryOf(term);
  if ("bad" in expiry) return { error: (await msg())("badTerm") };
  for (const courseId of courseIds) {
    const { error } = await supabase.rpc("grant_access", { p_user: userId, p_course: courseId, p_expires_at: expiry.value });
    if (error) return accessFailed(error);
  }
  done();
  return { message: (await msg())("accessGranted") };
}

/** Продлить: месяцы считаются от текущего срока (или от сегодня, если он вышел), дата ставится точно, «бессрочно» снимает срок. */
export async function extendAccess(slug: string, userId: string, target: AccessTarget, term: AccessTerm): Promise<ActionResult> {
  const { supabase, done } = await context(slug, "access");
  if (term.kind === "forever") return grantAccess(slug, userId, target, term);
  let args: { p_add?: string; p_until?: string };
  if (term.kind === "months") args = { p_add: `${term.months} months` };
  else {
    const expiry = expiryOf(term);
    if ("bad" in expiry || !expiry.value) return { error: (await msg())("badTerm") };
    args = { p_until: expiry.value };
  }
  const { error } = await supabase.rpc("extend_access", { p_user: userId, ...targetArgs(target), ...args });
  if (error) return accessFailed(error);
  done();
  return { message: (await msg())("accessExtended") };
}

export async function revokeAccess(slug: string, userId: string, target: AccessTarget): Promise<ActionResult> {
  const { supabase, done } = await context(slug, "access");
  const { error } = await supabase.rpc("revoke_access", { p_user: userId, ...targetArgs(target) });
  if (error) return accessFailed(error);
  done();
  return { message: (await msg())("accessRevoked") };
}

// ───── API-ключи школы: внешняя выдача доступа (бот, CRM, MCP) ─────

/**
 * Создаёт ключ и возвращает его открытым текстом один раз. В базу уходит только SHA-256 и последние 4 символа:
 * восстановить ключ потом нельзя, только создать новый.
 */
export async function createApiKey(slug: string, form: FormData): Promise<{ error: string } | { token: string }> {
  const { supabase, schoolId, done } = await context(slug, "access");
  const name = field(form, "name");
  if (!name) return { error: (await msg())("keyNameRequired") };
  const source = field(form, "source") === "mcp" ? "mcp" : "webhook";
  const token = `usk_${randomBytes(32).toString("base64url")}`;
  const { error } = await supabase.rpc("create_api_key", {
    p_school: schoolId,
    p_name: name.slice(0, 80),
    p_source: source,
    p_hash: createHash("sha256").update(token).digest("hex"),
    p_hint: token.slice(-4),
  });
  if (error) {
    if (error.code === "23514") return { error: await serverMessage(error.message) };
    console.error(error.message);
    return { error: (await msg())("saveFailed") };
  }
  done();
  return { token };
}

export async function revokeApiKey(slug: string, id: string): Promise<ActionResult> {
  const { supabase, done } = await context(slug, "access");
  const { error } = await supabase.rpc("revoke_api_key", { p_id: id });
  if (error) return failed(error);
  done();
  return { message: (await msg())("keyRevoked") };
}

export async function removeStudent(slug: string, userId: string): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "students");
  const { error } = await supabase.from("school_memberships").delete().eq("school_id", schoolId).eq("user_id", userId);
  if (error) return failed(error);
  done();
  redirect(`/${slug}/admin/students`);
}

// ───── Начальный пароль студентов ─────

/** Общий пароль новых студентов. Хранится открыто: админ должен видеть его, чтобы раздавать. */
export async function saveInitialPassword(slug: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "admin");
  const t = await getTranslations("InitialPassword");
  const password = String(form.get("password") ?? "").trim();
  if (password.length < 8) return { error: t("tooShort") };
  if (password.length > 72) return { error: t("tooLong") };
  const existing = await supabase.from("school_secrets").select("school_id").eq("school_id", schoolId).maybeSingle();
  if (existing.error) return failed(existing.error);
  const { error } = existing.data
    ? await supabase.from("school_secrets").update({ initial_password: password }).eq("school_id", schoolId)
    : await supabase.from("school_secrets").insert({ school_id: schoolId, initial_password: password });
  if (error) return failed(error);
  done();
  return { message: t("saved") };
}

// ───── Потоки ─────

export async function createStream(slug: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId } = await context(slug, "students");
  const name = field(form, "title");
  if (!name) return { error: (await msg())("streamName") };
  const { data, error } = await supabase.from("streams").insert({ school_id: schoolId, name }).select("id").single();
  if (error) return failed(error);
  redirect(`/${slug}/admin/streams/${data.id}`);
}

export async function saveStream(slug: string, id: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "students");
  const name = field(form, "name");
  if (!name) return { error: (await msg())("streamName") };
  const { error } = await supabase.from("streams").update({ name }).eq("id", id).eq("school_id", schoolId);
  if (error) return failed(error);
  done();
  return { message: (await msg())("saved") };
}

export async function deleteStream(slug: string, id: string): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "students");
  const { error } = await supabase.from("streams").delete().eq("id", id).eq("school_id", schoolId);
  if (error) return failed(error);
  done();
  redirect(`/${slug}/admin/streams`);
}

/** Курсы потока: открываются всем его студентам. */
export async function setStreamCourses(slug: string, streamId: string, courseIds: string[]): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "students");
  const current = await supabase.from("stream_courses").select("course_id").eq("school_id", schoolId).eq("stream_id", streamId);
  if (current.error) return failed(current.error);
  const had = new Set(current.data.map((row) => row.course_id));
  const want = new Set(courseIds);
  const add = [...want].filter((id) => !had.has(id));
  const drop = [...had].filter((id) => !want.has(id));
  if (add.length) {
    const { error } = await supabase
      .from("stream_courses")
      .insert(add.map((course_id) => ({ school_id: schoolId, stream_id: streamId, course_id })));
    if (error) return failed(error);
  }
  if (drop.length) {
    const { error } = await supabase
      .from("stream_courses")
      .delete()
      .eq("school_id", schoolId)
      .eq("stream_id", streamId)
      .in("course_id", drop);
    if (error) return failed(error);
  }
  done();
  return { message: (await msg())("streamCoursesSaved") };
}

/** Сохраняет список разрешённых email целиком; существующие аккаунты попадают в поток сразу. */
export async function saveStreamEmails(slug: string, streamId: string, emails: string[]): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "students");
  const { data, error } = await supabase.rpc("save_stream_invites", { p_stream: streamId, p_emails: emails });
  if (error) {
    console.error(error.message);
    return { error: error.code === "23514" ? await serverMessage(error.message) : (await msg())("listFailed") };
  }
  done();
  const attached = Number(data) || 0;
  const message = attached ? (await msg())("listSavedAdded", { count: attached }) : (await msg())("listSaved");
  // Сверх лимита тарифа база не добавляет, а оставляет приглашение непринятым — об этом надо сказать.
  const { data: usage } = await supabase.rpc("school_usage", { p_school: schoolId }).maybeSingle<PlanUsage>();
  const full = usage && (usage.state === "expired" || (usage.student_limit !== null && usage.students >= usage.student_limit));
  return { message: full ? (await msg())("noSeats", { message }) : message };
}

/** Убирает студента из потока. Приглашение остаётся принятым: повторное сохранение списка его не вернёт. */
export async function removeFromStream(slug: string, streamId: string, userId: string): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "students");
  const { error } = await supabase.from("stream_members").delete().eq("school_id", schoolId).eq("stream_id", streamId).eq("user_id", userId);
  if (error) return failed(error);
  done();
  return { message: (await msg())("studentRemoved") };
}

// ───── Команда ─────
// Аккаунты создаёт Edge Function manage-team, роль и отключение меняют функции базы: все только для админа.

/** Роль из формы: админ, готовый набор разделов или свой. */
function staffFields(form: FormData): { role: "admin" | "staff"; permissions: string[] } {
  const role = field(form, "role");
  if (role === "admin") return { role, permissions: [] };
  const preset = Object.hasOwn(ROLE_PRESETS, role) ? ROLE_PRESETS[role as keyof typeof ROLE_PRESETS] : null;
  const chosen = form.getAll("permission").map(String);
  return { role: "staff", permissions: preset ?? PERMISSIONS.filter((item) => chosen.includes(item)) };
}

export async function addStaff(slug: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "admin");
  const result = await invoke<{ userId: string; password?: string }>(supabase, "manage-team", {
    action: "add",
    schoolId,
    email: field(form, "email"),
    fullName: field(form, "fullName"),
    ...staffFields(form),
  });
  if ("error" in result) return result;
  done();
  const t = await getTranslations("TeamPage");
  return { message: result.password ? t("created") : t("linked"), password: result.password };
}

export async function resetStaffPassword(slug: string, userId: string): Promise<ActionResult> {
  const { supabase, schoolId } = await context(slug, "admin");
  const result = await invoke<{ password: string }>(supabase, "manage-team", { action: "reset_password", schoolId, userId });
  return "error" in result ? result : { password: result.password };
}

export async function saveStaff(slug: string, userId: string, form: FormData): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "admin");
  const { role, permissions } = staffFields(form);
  const { error } = await supabase.rpc("set_staff", {
    p_school: schoolId,
    p_user: userId,
    p_role: role,
    p_permissions: permissions,
    p_name: field(form, "fullName"),
  });
  if (error) return accessFailed(error);
  done();
  return { message: (await msg())("saved") };
}

export async function setStaffActive(slug: string, userId: string, active: boolean): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "admin");
  const { error } = await supabase.rpc("set_staff_active", { p_school: schoolId, p_user: userId, p_active: active });
  if (error) return accessFailed(error);
  done();
}

export async function removeStaff(slug: string, userId: string): Promise<ActionResult> {
  const { supabase, schoolId, done } = await context(slug, "admin");
  const { error } = await supabase.rpc("remove_staff", { p_school: schoolId, p_user: userId });
  if (error) return accessFailed(error);
  done();
}
