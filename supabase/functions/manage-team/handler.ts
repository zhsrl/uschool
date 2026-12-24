import { currentUser, type Deps, json, UUID } from "../_shared/http.ts";
import { temporaryPassword } from "../_shared/password.ts";

// Аккаунты сотрудников: для них нужен service_role. Смену роли, отключение и удаление делают функции базы.

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const PERMISSIONS = ["content", "students", "access"];

export async function manageTeam(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const { userClient } = deps;
  const user = await currentUser(deps);
  if (!user) return json({ error: "Требуется вход" }, 401);

  const schoolId = text(body.schoolId, 36);
  if (!UUID.test(schoolId)) return json({ error: "Не указана школа" }, 400);

  const { data: blocked, error: blockedError } = await userClient.rpc("is_school_blocked", { p_school: schoolId });
  if (blockedError) throw blockedError;
  if (blocked) return json({ error: "Школа приостановлена. Обратитесь в поддержку uschool." }, 403);

  const { data: admin, error: adminError } = await userClient.rpc("has_permission", { p_school: schoolId, p_permission: "admin" });
  if (adminError) throw adminError;
  if (!admin) return json({ error: "Нет прав администратора этой школы" }, 403);

  if (body.action === "add") return add(body, schoolId, deps);
  if (body.action === "reset_password") return resetPassword(body, schoolId, user.id, deps);
  return json({ error: "Неизвестное действие" }, 400);
}

async function add(body: Record<string, unknown>, schoolId: string, deps: Deps): Promise<Response> {
  const { adminClient } = deps;
  const email = text(body.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Проверьте email" }, 400);
  const role = body.role === "admin" ? "admin" : "staff";
  const chosen = Array.isArray(body.permissions) ? body.permissions : [];
  const permissions = role === "staff" ? PERMISSIONS.filter((permission) => chosen.includes(permission)) : [];
  if (role === "staff" && !permissions.length) return json({ error: "Выберите хотя бы один раздел" }, 400);

  const { data: existing, error: findError } = await adminClient.from("profiles").select("id").eq("email", email).maybeSingle();
  if (findError) throw findError;

  let userId: string = existing?.id;
  let password: string | undefined;

  if (userId) {
    // Существующий аккаунт только привязываем: его пароль не меняем и не показываем.
    const { data: member, error } = await adminClient
      .from("school_memberships")
      .select("role")
      .eq("school_id", schoolId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (member?.role === "student") return json({ error: "Это студент школы. Для сотрудника нужен другой email." }, 409);
    if (member) return json({ error: "Этот человек уже добавлен в школу" }, 409);
  } else {
    password = temporaryPassword();
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { created_by_school: schoolId },
    });
    if (error) return json({ error: `Не удалось создать аккаунт: ${error.message}` }, 502);
    userId = data.user.id;
    // Профиль создаёт триггер на auth.users.
    const { error: flagError } = await adminClient.from("profiles").update({ must_change_password: true }).eq("id", userId);
    if (flagError) {
      await adminClient.auth.admin.deleteUser(userId);
      throw flagError;
    }
  }

  const { error: memberError } = await adminClient
    .from("school_memberships")
    .insert({ school_id: schoolId, user_id: userId, role, permissions, full_name: text(body.fullName, 120) });
  if (memberError) {
    if (password) await adminClient.auth.admin.deleteUser(userId);
    throw memberError;
  }
  return json({ userId, password });
}

async function resetPassword(body: Record<string, unknown>, schoolId: string, callerId: string, deps: Deps): Promise<Response> {
  const { adminClient } = deps;
  const userId = text(body.userId, 36);
  if (!UUID.test(userId)) return json({ error: "Не указан сотрудник" }, 400);
  if (userId === callerId) return json({ error: "Свой пароль смените в настройках" }, 400);

  const { data: memberships, error } = await adminClient.from("school_memberships").select("school_id, role").eq("user_id", userId);
  if (error) throw error;
  const here = memberships.find((m: { school_id: string }) => m.school_id === schoolId);
  if (!here || here.role === "student") return json({ error: "Сотрудник не найден в школе" }, 404);

  // Школа не должна получать доступ к аккаунту, которым пользуются не только у неё.
  const { data: boss, error: bossError } = await adminClient.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (bossError) throw bossError;
  const { data: target } = await adminClient.auth.admin.getUserById(userId);
  if (boss || memberships.length > 1 || target.user?.app_metadata?.created_by_school !== schoolId) {
    return json({ error: "Этот аккаунт используется не только вашей школой: пароль может сменить только сам сотрудник" }, 403);
  }

  const password = temporaryPassword();
  // Сначала флаг: если смена пароля не пройдёт, человек просто задаст пароль заново.
  const { error: flagError } = await adminClient.from("profiles").update({ must_change_password: true }).eq("id", userId);
  if (flagError) throw flagError;
  const { error: updateError } = await adminClient.auth.admin.updateUserById(userId, { password });
  if (updateError) throw updateError;
  return json({ password });
}
