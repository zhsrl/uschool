"use server";

import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { invoke } from "@/lib/functions";
import { adminHome } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { getViewer, safeNext } from "@/lib/tenant";
import type { ActionResult } from "@/lib/types";

/** Записывает вход в историю студента: адрес и устройство берём из заголовков запроса. Сбой записи вход не ломает. */
async function recordLogin(supabase: Awaited<ReturnType<typeof createClient>>, schoolId: string | undefined) {
  if (!schoolId) return;
  const list = await headers();
  const ip = list.get("x-forwarded-for")?.split(",")[0]?.trim() || list.get("x-real-ip") || "";
  await supabase.rpc("record_login", { p_school: schoolId, p_ip: ip, p_user_agent: list.get("user-agent") ?? "" });
}

export async function signIn(slug: string, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  const t = await getTranslations("Auth");
  if (error) return { error: t(error.status === 429 ? "tooMany" : "badCredentials") };

  const { data: school } = await supabase.rpc("get_school_public", { p_slug: slug });
  const { data: membership } = await supabase
    .from("school_memberships")
    .select("role, permissions, is_active")
    .eq("school_id", school?.[0]?.id)
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (!membership?.is_active) {
    await supabase.auth.signOut({ scope: "local" });
    return { error: t("noAccessContact") };
  }
  const { data: blocked } = await supabase.rpc("is_school_blocked", { p_school: school?.[0]?.id });
  if (blocked) {
    await supabase.auth.signOut({ scope: "local" });
    return { error: t("schoolSuspended") };
  }
  await recordLogin(supabase, school?.[0]?.id);
  // Начальный пароль школы или первый вход: сначала экран «Новый пароль».
  const { data: profile } = await supabase.from("profiles").select("must_change_password").eq("id", data.user.id).maybeSingle();
  if (profile?.must_change_password) redirect(`/${slug}/set-password`);
  redirect(safeNext(slug, form.get("next")) ?? adminHome(slug, membership));
}

/** Регистрация по коду потока. Проверки делает функция account; после неё сразу входим. */
export async function register(slug: string, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const t = await getTranslations("Auth");
  if (password.length < 8) return { error: t("passwordShort") };
  const result = await invoke<{ ok: true }>(supabase, "account", {
    action: "register",
    slug,
    email,
    password,
    code: String(form.get("code") ?? ""),
  });
  if ("error" in result) return result;

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(`/${slug}/login`);
  const { data: school } = await supabase.rpc("get_school_public", { p_slug: slug });
  await recordLogin(supabase, school?.[0]?.id);
  redirect(`/${slug}/courses`);
}

export async function signOut(slug: string) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect(`/${slug}/login`);
}

export async function requestPasswordReset(slug: string, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const email = String(form.get("email") ?? "").trim();
  const t = await getTranslations("Auth");
  if (!email) return { error: t("enterEmail") };
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/${slug}/set-password`,
  });
  return { message: t("resetSent") };
}

export async function setPassword(slug: string, form: FormData): Promise<ActionResult> {
  const { user, supabase, school, membership } = await getViewer(slug);
  if (!user || !membership) redirect(`/${slug}/login`);
  const password = String(form.get("password") ?? "");
  const t = await getTranslations("Auth");
  if (password.length < 8) return { error: t("passwordShort") };
  if (password !== form.get("confirm")) return { error: t("mismatch") };
  // Пароль меняет функция: она запрещает начальный пароль и снимает флаг обязательной смены.
  const result = await invoke<{ ok: true }>(supabase, "account", { action: "change_password", schoolId: school.id, password });
  if ("error" in result) return result;
  redirect(adminHome(slug, membership));
}

/** Отключить ИИ-приложение от своего аккаунта: его токены перестают работать. */
export async function disconnectAgent(clientId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.oauth.revokeGrant({ clientId });
  const t = await getTranslations("McpConnect");
  if (error) return { error: error.message };
  revalidatePath("/[school]/admin", "layout");
  return { message: t("disconnected") };
}
