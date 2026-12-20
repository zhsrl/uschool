import { type Deps, json, UUID } from "../_shared/http.ts";

// Внешняя выдача и отзыв доступа к курсам и потокам: Telegram-бот, CRM, MCP-агент.
// Вызывающий подтверждается API-ключом школы (Authorization: Bearer …); ключ привязан к одной школе, а в базе лежит
// только его SHA-256. Все правила срока, дублей и журнала — в функциях базы external_grant_access / external_revoke_access.
//
// POST { action: "grant", email, order_id, course_id | stream_id, months | days | expires_at, full_name?, phone? }
//   months / days / expires_at — не больше одного; ничего не указано — бессрочно.
// POST { action: "revoke", email, order_id, course_id | stream_id }

const MAX_BODY = 20_000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NO_PASSWORD = "Сначала задайте начальный пароль студентов: Школа → Настройки.";

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const bad = (error: string, status = 400) => json({ error }, status);

type Target = { course?: string; stream?: string };

/** Курс или поток из тела запроса: ровно одно из двух, и принадлежит школе ключа. */
async function parseTarget(body: Record<string, unknown>, schoolId: string, deps: Pick<Deps, "adminClient">): Promise<Target | Response> {
  const course = text(body.course_id, 36);
  const stream = text(body.stream_id, 36);
  if (Boolean(course) === Boolean(stream)) return bad("Укажите course_id или stream_id (одно из двух)");
  if (!UUID.test(course || stream)) return bad("Некорректный идентификатор курса или потока");
  const table = course ? "courses" : "streams";
  const { data, error } = await deps.adminClient.from(table).select("id").eq("id", course || stream).eq("school_id", schoolId).maybeSingle();
  if (error) throw error;
  if (!data) return bad(course ? "Курс не найден в этой школе" : "Поток не найден в этой школе", 404);
  return course ? { course } : { stream };
}

/** Срок выдачи: months, days или expires_at; ничего — бессрочно. */
function parseTerm(body: Record<string, unknown>): { duration: string | null; expiresAt: string | null } | Response {
  const given = ["months", "days", "expires_at"].filter((key) => body[key] !== undefined && body[key] !== null);
  if (given.length > 1) return bad("Укажите одно: months, days или expires_at");
  if (body.months !== undefined && body.months !== null) {
    const months = body.months;
    if (typeof months !== "number" || !Number.isInteger(months) || months < 1 || months > 120) return bad("months — целое число от 1 до 120");
    return { duration: `${months} months`, expiresAt: null };
  }
  if (body.days !== undefined && body.days !== null) {
    const days = body.days;
    if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 3650) return bad("days — целое число от 1 до 3650");
    return { duration: `${days} days`, expiresAt: null };
  }
  if (body.expires_at !== undefined && body.expires_at !== null) {
    const raw = typeof body.expires_at === "string" ? Date.parse(body.expires_at) : NaN;
    if (Number.isNaN(raw) || raw <= Date.now()) return bad("expires_at — дата в будущем, например 2027-03-12T23:59:00+05:00");
    return { duration: null, expiresAt: new Date(raw).toISOString() };
  }
  return { duration: null, expiresAt: null };
}

/** Начальный пароль школы: общий для новых студентов, его задаёт админ в настройках. */
async function initialPassword(adminClient: Deps["adminClient"], schoolId: string): Promise<string | null> {
  const { data, error } = await adminClient.from("school_secrets").select("initial_password").eq("school_id", schoolId).maybeSingle();
  if (error) throw error;
  return data?.initial_password ?? null;
}

type Student = { userId: string; account: "created" | "linked" | "existing"; password?: string };

/**
 * Находит студента по email или заводит: нет аккаунта — создаёт с начальным паролем школы (студент обязан сменить его
 * при входе), аккаунт есть, но не в этой школе — добавляет в школу, пароль не трогает. Пароль возвращается только
 * новому аккаунту и тому, кто ещё не менял начальный пароль (иначе потерянный ответ не повторить).
 */
async function ensureStudent(
  deps: Pick<Deps, "adminClient">,
  schoolId: string,
  email: string,
  fullName: string,
  phone: string,
): Promise<Student | Response> {
  const { adminClient } = deps;
  const { data: profile, error: findError } = await adminClient.from("profiles").select("id, must_change_password").eq("email", email).maybeSingle();
  if (findError) throw findError;

  if (profile) {
    const { data: member } = await adminClient
      .from("school_memberships")
      .select("role")
      .eq("school_id", schoolId)
      .eq("user_id", profile.id)
      .maybeSingle();
    if (member) {
      if (member.role !== "student") return bad("Этот email принадлежит администратору школы: доступ ему не выдаётся", 409);
      let password: string | undefined;
      if (profile.must_change_password) {
        const { data: auth } = await adminClient.auth.admin.getUserById(profile.id);
        if (auth.user?.app_metadata?.created_by_school === schoolId) password = (await initialPassword(adminClient, schoolId)) ?? undefined;
      }
      return { userId: profile.id, account: "existing", password };
    }
    const { error } = await adminClient
      .from("school_memberships")
      .insert({ school_id: schoolId, user_id: profile.id, role: "student", full_name: fullName, phone });
    if (error) {
      if (error.code === "US001") return bad(error.message, 409);
      throw error;
    }
    const { error: inviteError } = await adminClient.rpc("apply_invites", { p_user: profile.id });
    if (inviteError) throw inviteError;
    return { userId: profile.id, account: "linked" };
  }

  const password = await initialPassword(adminClient, schoolId);
  if (!password) return bad(NO_PASSWORD, 409);
  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { created_by_school: schoolId },
  });
  if (error) return bad(`Не удалось создать аккаунт: ${error.message}`, 502);
  const userId: string = data.user.id;
  // Профиль создаёт триггер на auth.users.
  const { error: flagError } = await adminClient.from("profiles").update({ must_change_password: true }).eq("id", userId);
  if (flagError) {
    await adminClient.auth.admin.deleteUser(userId);
    throw flagError;
  }
  const { error: memberError } = await adminClient
    .from("school_memberships")
    .insert({ school_id: schoolId, user_id: userId, role: "student", full_name: fullName, phone });
  if (memberError) {
    await adminClient.auth.admin.deleteUser(userId);
    // US001 — отказ по тарифу, текст готов.
    if (memberError.code === "US001") return bad(memberError.message, 409);
    throw memberError;
  }
  const { error: inviteError } = await adminClient.rpc("apply_invites", { p_user: userId });
  if (inviteError) throw inviteError;
  return { userId, account: "created", password };
}

export async function accessWebhook(raw: string, token: string, deps: Pick<Deps, "adminClient" | "env">): Promise<Response> {
  if (!token) return bad("Нужен API-ключ: заголовок Authorization: Bearer …", 401);
  if (raw.length > MAX_BODY) return bad("Слишком большой запрос", 413);
  const { adminClient } = deps;

  const { data: keys, error: keyError } = await adminClient.rpc("verify_api_key", { p_hash: await sha256Hex(token) });
  if (keyError) throw keyError;
  const key = (keys as { school_id: string; source: "webhook" | "mcp" }[] | null)?.[0];
  if (!key) return bad("Неверный или отозванный API-ключ", 401);
  const { school_id: schoolId, source } = key;

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed;
  } catch {
    return bad("Тело запроса — JSON-объект");
  }

  const action = body.action;
  if (action !== "grant" && action !== "revoke") return bad("action: grant или revoke");
  const email = text(body.email, 254).toLowerCase();
  if (!EMAIL.test(email)) return bad("Проверьте email");
  const orderId = text(body.order_id, 200);
  if (!orderId) return bad("Нужен order_id: номер заказа в вашей системе (по нему защищаем от дублей)");

  const target = await parseTarget(body, schoolId, deps);
  if (target instanceof Response) return target;
  const targetArgs = { p_course: target.course ?? null, p_stream: target.stream ?? null };

  if (action === "revoke") {
    const { data: profile, error } = await adminClient.from("profiles").select("id").eq("email", email).maybeSingle();
    if (error) throw error;
    if (!profile) return bad("Студент не найден", 404);
    const { data: status, error: rpcError } = await adminClient.rpc("external_revoke_access", {
      p_school: schoolId,
      p_user: profile.id,
      p_source: source,
      p_external_ref: orderId,
      ...targetArgs,
    });
    if (rpcError) return rpcFailure(rpcError);
    if (status === "not_found") return bad("У студента нет такого доступа", 404);
    return json({ status, user_id: profile.id });
  }

  const term = parseTerm(body);
  if (term instanceof Response) return term;

  const student = await ensureStudent(deps, schoolId, email, text(body.full_name, 120), text(body.phone, 32));
  if (student instanceof Response) return student;

  const { data: rows, error: rpcError } = await adminClient.rpc("external_grant_access", {
    p_school: schoolId,
    p_user: student.userId,
    p_source: source,
    p_external_ref: orderId,
    p_expires_at: term.expiresAt,
    p_duration: term.duration,
    ...targetArgs,
  });
  if (rpcError) return rpcFailure(rpcError);
  const result = (rows as { result: string; access_expires_at: string | null }[])[0];

  const { data: school, error: schoolError } = await adminClient.from("schools").select("slug").eq("id", schoolId).single();
  if (schoolError) throw schoolError;
  const siteUrl = deps.env("SITE_URL");
  return json({
    status: result.result,
    account: student.account,
    user_id: student.userId,
    expires_at: result.access_expires_at,
    login_url: siteUrl ? `${siteUrl}/${school.slug}/login` : null,
    // Только новому студенту: логин — его email, пароль — общий начальный пароль школы, при входе его сменят.
    ...(student.password ? { password: student.password } : {}),
  });
}

/** Ошибки функций базы с готовым текстом: тариф и приостановка школы — 409/403, проверка данных — 400. */
function rpcFailure(error: { code?: string; message: string }): Response {
  if (error.code === "US001") return bad(error.message, 403);
  if (error.code === "23514") return bad(error.message, 400);
  throw error;
}
