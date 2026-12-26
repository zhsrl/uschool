import { currentUser, type Deps, json, UUID } from "../_shared/http.ts";

/** Общий начальный пароль школы. Его задаёт админ в настройках; студент обязан сменить его при первом входе. */
async function initialPassword(adminClient: Deps["adminClient"], schoolId: string): Promise<string | null> {
  const { data, error } = await adminClient.from("school_secrets").select("initial_password").eq("school_id", schoolId).maybeSingle();
  if (error) throw error;
  return data?.initial_password ?? null;
}

const NO_PASSWORD = "Сначала задайте начальный пароль студентов: Школа → Настройки.";

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export async function manageStudents(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const { userClient, adminClient } = deps;
  const user = await currentUser(deps);
  if (!user) return json({ error: "Требуется вход" }, 401);

  const schoolId = text(body.schoolId, 36);
  if (!UUID.test(schoolId)) return json({ error: "Не указана школа" }, 400);

  const { data: blocked, error: blockedError } = await userClient.rpc("is_school_blocked", { p_school: schoolId });
  if (blockedError) throw blockedError;
  if (blocked) return json({ error: "Школа приостановлена. Обратитесь в поддержку uschool." }, 403);

  // Админ или сотрудник с разделом «Студенты»: права считает база от имени вызывающего.
  const { data: allowed, error: allowedError } = await userClient.rpc("has_permission", { p_school: schoolId, p_permission: "students" });
  if (allowedError) throw allowedError;
  if (!allowed) return json({ error: "Нет прав администратора этой школы" }, 403);

  if (body.action === "add") return addStudent(body, schoolId, deps);

  if (body.action === "reset_password") {
    const userId = text(body.userId, 36);
    if (!UUID.test(userId)) return json({ error: "Не указан студент" }, 400);

    const { data: memberships, error } = await adminClient
      .from("school_memberships")
      .select("school_id, role")
      .eq("user_id", userId);
    if (error) throw error;
    const here = memberships.find((m: { school_id: string }) => m.school_id === schoolId);
    if (here?.role !== "student") return json({ error: "Студент не найден в этой школе" }, 404);

    // Школа не должна получать доступ к аккаунту, которым пользуются в других.
    const { data: target } = await adminClient.auth.admin.getUserById(userId);
    if (memberships.length > 1 || target.user?.app_metadata?.created_by_school !== schoolId) {
      return json(
        { error: "Этот аккаунт используется не только вашей школой: пароль может сменить только сам студент" },
        403,
      );
    }
    const password = await initialPassword(adminClient, schoolId);
    if (!password) return json({ error: NO_PASSWORD }, 400);
    const { error: updateError } = await adminClient.auth.admin.updateUserById(userId, { password });
    if (updateError) throw updateError;
    // Студент снова обязан задать свой пароль.
    const { error: flagError } = await adminClient.from("profiles").update({ must_change_password: true }).eq("id", userId);
    if (flagError) throw flagError;
    return json({ password });
  }

  return json({ error: "Неизвестное действие" }, 400);
}

async function addStudent(body: Record<string, unknown>, schoolId: string, deps: Deps): Promise<Response> {
  const { adminClient, env } = deps;
  const email = text(body.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Проверьте email" }, 400);
  const courseIds = Array.isArray(body.courseIds)
    ? body.courseIds.filter((id): id is string => typeof id === "string" && UUID.test(id))
    : [];
  // Срок доступа к выбранным курсам: дата в будущем; нет или неверная — бессрочно.
  const expiresAt =
    typeof body.expiresAt === "string" && !Number.isNaN(Date.parse(body.expiresAt)) && Date.parse(body.expiresAt) > Date.now()
      ? new Date(body.expiresAt).toISOString()
      : null;

  const { data: school, error: schoolError } = await adminClient.from("schools").select("slug").eq("id", schoolId).single();
  if (schoolError) throw schoolError;

  const { data: existing, error: findError } = await adminClient.from("profiles").select("id").eq("email", email).maybeSingle();
  if (findError) throw findError;

  let userId: string = existing?.id;
  let status: "linked" | "created" | "invited" = "linked";
  let password: string | undefined;

  if (userId) {
    // Существующий аккаунт только привязываем: его пароль не меняем и не показываем.
    const { data: member } = await adminClient
      .from("school_memberships")
      .select("user_id")
      .eq("school_id", schoolId)
      .eq("user_id", userId)
      .maybeSingle();
    if (member) return json({ error: "Этот человек уже добавлен в школу" }, 409);
  } else if (body.mode === "invite") {
    const siteUrl = env("SITE_URL");
    if (!siteUrl) return json({ error: "Не задан секрет SITE_URL у функции" }, 500);
    const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${siteUrl}/${school.slug}/set-password`,
    });
    if (error) return json({ error: `Не удалось отправить приглашение: ${error.message}` }, 502);
    userId = data.user.id;
    status = "invited";
    await adminClient.auth.admin.updateUserById(userId, { app_metadata: { created_by_school: schoolId } });
  } else {
    const initial = await initialPassword(adminClient, schoolId);
    if (!initial) return json({ error: NO_PASSWORD }, 400);
    password = initial;
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { created_by_school: schoolId },
    });
    if (error) return json({ error: `Не удалось создать аккаунт: ${error.message}` }, 502);
    userId = data.user.id;
    status = "created";
    // Профиль создаёт триггер на auth.users.
    const { error: flagError } = await adminClient.from("profiles").update({ must_change_password: true }).eq("id", userId);
    if (flagError) {
      await adminClient.auth.admin.deleteUser(userId);
      throw flagError;
    }
  }

  const { error: memberError } = await adminClient.from("school_memberships").insert({
    school_id: schoolId,
    user_id: userId,
    role: "student",
    full_name: text(body.fullName, 120),
    phone: text(body.phone, 32),
  });
  if (memberError) {
    if (status !== "linked") await adminClient.auth.admin.deleteUser(userId);
    // US001 — отказ по тарифу, текст готов для админа.
    if (memberError.code === "US001") return json({ error: memberError.message }, 409);
    throw memberError;
  }

  if (courseIds.length) {
    // Составной внешний ключ не даст назначить курс другой школы.
    const { error } = await adminClient
      .from("course_enrollments")
      .insert(courseIds.map((course_id) => ({ school_id: schoolId, course_id, user_id: userId, expires_at: expiresAt, source: deps.agent ? "mcp" : "manual" })));
    if (error) throw error;
  }

  // Если email уже есть в списке разрешённых какого-то потока, студент сразу попадает в него.
  const { error: inviteError } = await adminClient.rpc("apply_invites", { p_user: userId });
  if (inviteError) throw inviteError;

  return json({ status, userId, password });
}
