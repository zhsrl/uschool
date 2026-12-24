import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { adminHome, can, type Need } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { Membership, School } from "@/lib/types";

export const getSchool = cache(async (slug: string): Promise<School> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_school_public", { p_slug: slug });
  if (error) throw new Error(error.message);
  const school = (data as School[])[0];
  if (!school) notFound();
  return school;
});

export const getViewer = cache(async (slug: string) => {
  const school = await getSchool(slug);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { school, supabase, user: null, membership: null, mustChangePassword: false, blocked: false };
  const [{ data }, { data: profile }, { data: blocked }] = await Promise.all([
    supabase.from("school_memberships").select("*").eq("school_id", school.id).eq("user_id", user.id).maybeSingle(),
    supabase.from("profiles").select("must_change_password").eq("id", user.id).maybeSingle(),
    supabase.rpc("is_school_blocked", { p_school: school.id }),
  ]);
  const membership = (data as Membership | null)?.is_active ? (data as Membership) : null;
  return { school, supabase, user, membership, mustChangePassword: profile?.must_change_password === true, blocked: blocked === true };
});

/** Участник школы. Иначе — на вход этой школы с возвратом на `next`. */
export async function requireMember(slug: string, next?: string) {
  const viewer = await getViewer(slug);
  if (!viewer.user) redirect(`/${slug}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  if (!viewer.membership) redirect(`/${slug}/login?error=no-access`);
  // Школу приостановил владелец платформы: объяснение — на странице входа.
  if (viewer.blocked) redirect(`/${slug}/login`);
  // Начальный пароль надо сменить до любой работы в школе.
  if (viewer.mustChangePassword) redirect(`/${slug}/set-password`);
  return { ...viewer, user: viewer.user, membership: viewer.membership };
}

/** Админ или сотрудник хотя бы с одним из прав. Иначе — в свой раздел или в кабинет студента. */
export async function requirePermission(slug: string, ...need: Need[]) {
  const viewer = await requireMember(slug, `/${slug}/admin`);
  if (!can(viewer.membership, ...need)) redirect(adminHome(slug, viewer.membership));
  return viewer;
}

/** Любой, у кого есть хоть что-то в админке. */
export const requireStaff = (slug: string) => requirePermission(slug, "content", "students", "access");

export const requireAdmin = (slug: string) => requirePermission(slug, "admin");

/** Путь возврата принимаем только внутри той же школы (защита от открытого редиректа). */
export function safeNext(slug: string, next: unknown): string | null {
  if (typeof next !== "string" || !next.startsWith(`/${slug}/`) || /\/\/|\\|\.\./.test(next)) return null;
  return next;
}
