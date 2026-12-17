import { currentUser, type Deps, json, UUID } from "../_shared/http.ts";

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Неудачные попытки на школу за окно: больше — отказываем всем, пока окно не пройдёт (защита от перебора кодов). */
const WINDOW_MINUTES = 10;
const MAX_FAILURES = 20;

export async function account(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  if (body.action === "register") return register(body, deps);
  if (body.action === "change_password") return changePassword(body, deps);
  return json({ error: "Неизвестное действие" }, 400);
}

/**
 * Регистрация по коду потока. Все проверки здесь, на сервере: список разрешённых email клиенту не отдаётся,
 * публичной регистрации в Auth нет (аккаунт создаёт только эта функция). Подтверждение email не требуется:
 * доступ даёт сочетание «код потока + email из списка».
 */
async function register(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const { adminClient } = deps;
  const email = text(body.email, 254).toLowerCase();
  const code = text(body.code, 20).toUpperCase();
  const password = typeof body.password === "string" ? body.password : "";
  if (!EMAIL.test(email)) return json({ error: "Проверьте email" }, 400);
  if (password.length < 8 || password.length > 72) return json({ error: "Пароль: от 8 до 72 символов" }, 400);
  if (!code) return json({ error: "Введите код потока" }, 400);

  const { data: school, error: schoolError } = await adminClient
    .from("schools")
    .select("id")
    .eq("slug", text(body.slug, 40))
    .maybeSingle();
  if (schoolError) throw schoolError;
  if (!school) return json({ error: "Школа не найдена" }, 404);
  const { data: blocked, error: blockedError } = await adminClient.rpc("is_school_blocked", { p_school: school.id });
  if (blockedError) throw blockedError;
  if (blocked) return json({ error: "Школа приостановлена. Обратитесь к администратору школы." }, 403);

  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString();
  const { count, error: countError } = await adminClient
    .from("registration_failures")
    .select("id", { count: "exact", head: true })
    .eq("school_id", school.id)
    .gte("created_at", since);
  if (countError) throw countError;
  if ((count ?? 0) >= MAX_FAILURES) {
    return json({ error: "Слишком много неудачных попыток. Подождите несколько минут." }, 429);
  }

  const fail = async (error: string, status: number) => {
    await adminClient.from("registration_failures").insert({ school_id: school.id });
    // Заодно чистим старые записи, отдельной задачи для этого нет.
    await adminClient
      .from("registration_failures")
      .delete()
      .lt("created_at", new Date(Date.now() - 24 * 3_600_000).toISOString());
    return json({ error }, status);
  };

  const { data: stream, error: streamError } = await adminClient
    .from("streams")
    .select("id")
    .eq("school_id", school.id)
    .eq("code", code)
    .maybeSingle();
  if (streamError) throw streamError;
  if (!stream) return fail("Код потока не найден. Проверьте код и попробуйте снова.", 404);

  const { data: invite, error: inviteError } = await adminClient
    .from("stream_invites")
    .select("email")
    .eq("stream_id", stream.id)
    .eq("email", email)
    .maybeSingle();
  if (inviteError) throw inviteError;
  if (!invite) return fail("Для этого email нет доступа к потоку. Обратитесь к администратору школы.", 403);

  const { data: existing, error: existingError } = await adminClient.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existingError) throw existingError;
  if (existing) return json({ error: "Этот email уже зарегистрирован. Войдите в аккаунт.", exists: true }, 409);

  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { created_by_school: school.id },
  });
  if (error) {
    // Параллельная регистрация того же email.
    if (/already|registered|exists/i.test(error.message)) {
      return json({ error: "Этот email уже зарегистрирован. Войдите в аккаунт.", exists: true }, 409);
    }
    return json({ error: "Не удалось создать аккаунт. Попробуйте ещё раз." }, 502);
  }

  const { error: applyError } = await adminClient.rpc("apply_invites", { p_user: data.user.id });
  if (applyError) {
    await adminClient.auth.admin.deleteUser(data.user.id);
    throw applyError;
  }
  // Если мест по тарифу нет, приглашение не применяется: аккаунт без школы не оставляем.
  const { data: member, error: memberError } = await adminClient
    .from("school_memberships")
    .select("user_id")
    .eq("school_id", school.id)
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (memberError) throw memberError;
  if (!member) {
    await adminClient.auth.admin.deleteUser(data.user.id);
    return json({ error: "Сейчас записаться в школу нельзя: мест нет. Обратитесь к администратору школы." }, 409);
  }
  return json({ ok: true });
}

/**
 * Смена пароля: проверяет длину и запрещает начальный пароль школы, меняет пароль и снимает флаг
 * must_change_password. Флаг не снимается ничем другим, поэтому минуя эту функцию обязательную смену не обойти.
 */
async function changePassword(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const { adminClient, userClient } = deps;
  const user = await currentUser(deps);
  if (!user) return json({ error: "Требуется вход" }, 401);

  const schoolId = text(body.schoolId, 36);
  if (!UUID.test(schoolId)) return json({ error: "Не указана школа" }, 400);
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 8) return json({ error: "Пароль — не короче 8 символов" }, 400);
  if (password.length > 72) return json({ error: "Пароль — не длиннее 72 символов" }, 400);

  // Своё членство читается и при обязательной смене пароля (политика memberships_select).
  const { data: member } = await userClient
    .from("school_memberships")
    .select("is_active")
    .eq("school_id", schoolId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!member?.is_active) return json({ error: "Нет доступа к школе" }, 403);

  // Начальные пароли всех школ студента: ни один из них новым быть не может.
  const { data: memberships, error: membershipsError } = await adminClient
    .from("school_memberships")
    .select("school_id")
    .eq("user_id", user.id);
  if (membershipsError) throw membershipsError;
  const { data: secrets, error: secretsError } = await adminClient
    .from("school_secrets")
    .select("initial_password")
    .in("school_id", memberships.map((m: { school_id: string }) => m.school_id));
  if (secretsError) throw secretsError;
  if (secrets.some((row: { initial_password: string }) => row.initial_password === password)) {
    return json({ error: "Новый пароль не должен совпадать с начальным" }, 400);
  }

  const { error } = await adminClient.auth.admin.updateUserById(user.id, { password });
  if (error) return json({ error: "Не удалось сменить пароль. Выберите другой." }, 400);
  const { error: flagError } = await adminClient.from("profiles").update({ must_change_password: false }).eq("id", user.id);
  if (flagError) throw flagError;
  return json({ ok: true });
}
