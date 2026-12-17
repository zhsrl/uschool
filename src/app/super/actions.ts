"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { invoke } from "@/lib/functions";
import { requireSuper } from "@/lib/super";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const msg = () => getTranslations("Super");

export async function superSignIn(form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error) return { error: (await msg())(error.status === 429 ? "tooMany" : "badCredentials") };
  const { data: isSuper } = await supabase.rpc("is_platform_admin");
  if (!isSuper) {
    await supabase.auth.signOut({ scope: "local" });
    return { error: (await msg())("badCredentials") };
  }
  redirect("/super");
}

export async function superSignOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/super/login");
}

export async function createSchool(form: FormData): Promise<ActionResult> {
  const { supabase } = await requireSuper();
  const result = await invoke<{ slug: string; password?: string }>(supabase, "platform", {
    action: "create_school",
    slug: String(form.get("slug") ?? ""),
    name: String(form.get("name") ?? ""),
    email: String(form.get("email") ?? ""),
  });
  if ("error" in result) return result;

  // Новая школа уже получила пробный период; выбранный тариф ставим поверх него.
  const plan = String(form.get("plan") ?? "trial");
  const planFailed =
    plan !== "trial" &&
    (await supabase.rpc("platform_set_plan", { p_slug: result.slug, p_plan: plan, p_term: String(form.get("term") ?? "") })).error;
  revalidatePath("/super");

  // Ошибку не возвращаем: школа уже есть, и временный пароль не должен пропасть.
  const t = await msg();
  let message = t("createdMessage", { slug: result.slug });
  if (!result.password) message += `. ${t("adminExisted")}`;
  if (planFailed) message += `. ${t("planNotApplied")}`;
  return { password: result.password, message };
}

export async function resetAdminPassword(schoolId: string, userId: string): Promise<ActionResult> {
  const { supabase } = await requireSuper();
  return invoke<{ password: string }>(supabase, "platform", { action: "reset_admin_password", schoolId, userId });
}

export async function setPlan(slug: string, form: FormData): Promise<ActionResult> {
  const { supabase } = await requireSuper();
  const { error } = await supabase.rpc("platform_set_plan", {
    p_slug: slug,
    p_plan: String(form.get("plan") ?? ""),
    p_term: String(form.get("term") ?? ""),
  });
  if (error) return { error: (await msg())("failed") };
  revalidatePath("/super", "layout");
  return { message: (await msg())("planUpdated") };
}

export async function setBlocked(schoolId: string, blocked: boolean): Promise<ActionResult> {
  const { supabase } = await requireSuper();
  const { error } = await supabase.rpc("platform_set_blocked", { p_school: schoolId, p_blocked: blocked });
  if (error) return { error: (await msg())("failed") };
  revalidatePath("/super", "layout");
  return { message: (await msg())(blocked ? "schoolBlocked" : "schoolUnblocked") };
}

export async function changeSuperPassword(form: FormData): Promise<ActionResult> {
  const { supabase } = await requireSuper();
  const password = String(form.get("password") ?? "");
  if (password.length < 12) return { error: (await msg())("short") };
  if (password !== form.get("confirm")) return { error: (await msg())("mismatch") };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: (await msg())("changeFailed") };
  return { message: (await msg())("changed") };
}
