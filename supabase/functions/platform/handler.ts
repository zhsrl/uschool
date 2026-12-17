import { currentUser, type Deps, json, UUID } from "../_shared/http.ts";

// Действия владельца платформы, которым нужен service_role: завести школу и выдать админу новый пароль.

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;

/** 16 случайных символов (12 байт). */
const temporaryPassword = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12)))).replaceAll("+", "-").replaceAll("/", "_");

export async function platform(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  if (!(await currentUser(deps))) return json({ error: "Требуется вход" }, 401);
  // Права проверяет база от имени вызывающего: super и вход со вторым фактором.
  const { error } = await deps.userClient.rpc("require_super");
  if (error) return json({ error: "Нет доступа" }, 403);

  if (body.action === "create_school") return createSchool(body, deps);
  if (body.action === "reset_admin_password") return resetAdminPassword(body, deps);
  return json({ error: "Неизвестное действие" }, 400);
}

async function createSchool(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const { adminClient } = deps;
  const slug = text(body.slug, 60).toLowerCase();
  const name = text(body.name, 120);
  const email = text(body.email, 254).toLowerCase();
  if (!SLUG.test(slug)) return json({ error: "Адрес: латиница, цифры и дефис, до 40 символов" }, 400);
  if (!name) return json({ error: "Введите название школы" }, 400);
  if (!EMAIL.test(email)) return json({ error: "Проверьте email" }, 400);

  const { data: existing, error: findError } = await adminClient.from("profiles").select("id").eq("email", email).maybeSingle();
  if (findError) throw findError;

  const { data: school, error: schoolError } = await adminClient.from("schools").insert({ slug, name }).select("id").single();
  if (schoolError?.code === "23505") return json({ error: "Школа с таким адресом уже есть" }, 409);
  if (schoolError?.code === "23514") return json({ error: "Этот адрес занят платформой, выберите другой" }, 400);
  if (schoolError) throw schoolError;

  // Дальше любой сбой откатываем: иначе останется школа без админа или лишний аккаунт.
  let userId: string | undefined = existing?.id;
  let password: string | undefined;
  try {
    if (!userId) {
      password = temporaryPassword();
      const { data, error } = await adminClient.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw error;
      userId = data.user.id as string;
      const { error: flagError } = await adminClient.from("profiles").update({ must_change_password: true }).eq("id", userId);
      if (flagError) throw flagError;
    }
    const { error } = await adminClient.from("school_memberships").insert({ school_id: school.id, user_id: userId, role: "admin" });
    if (error) throw error;
  } catch (cause) {
    await adminClient.from("schools").delete().eq("id", school.id);
    if (password && userId) await adminClient.auth.admin.deleteUser(userId);
    throw cause;
  }
  // Пароля нет, если аккаунт уже был: его не меняем.
  return json({ slug, email, password });
}

async function resetAdminPassword(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const { adminClient } = deps;
  const schoolId = text(body.schoolId, 36);
  const userId = text(body.userId, 36);
  if (!UUID.test(schoolId) || !UUID.test(userId)) return json({ error: "Не указан администратор" }, 400);

  const { data: member, error: memberError } = await adminClient
    .from("school_memberships")
    .select("role")
    .eq("school_id", schoolId)
    .eq("user_id", userId)
    .maybeSingle();
  if (memberError) throw memberError;
  if (member?.role !== "admin") return json({ error: "Администратор не найден в этой школе" }, 404);

  const { data: boss, error: bossError } = await adminClient.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (bossError) throw bossError;
  if (boss) return json({ error: "Пароль super отсюда не меняется" }, 403);

  const password = temporaryPassword();
  // Сначала флаг: если смена пароля не пройдёт, человек просто задаст пароль заново.
  const { error: flagError } = await adminClient.from("profiles").update({ must_change_password: true }).eq("id", userId);
  if (flagError) throw flagError;
  const { error } = await adminClient.auth.admin.updateUserById(userId, { password });
  if (error) throw error;
  return json({ password });
}
