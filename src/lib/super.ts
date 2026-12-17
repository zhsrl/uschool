import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { PlatformSchool, School } from "@/lib/types";

/** Кто открыл панель платформы. */
export const getSuperViewer = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, isSuper: false };
  const { data: isSuper } = await supabase.rpc("is_platform_admin");
  return { supabase, user, isSuper: isSuper === true };
});

export async function requireSuper() {
  const viewer = await getSuperViewer();
  if (!viewer.isSuper) redirect("/super/login");
  return viewer;
}

/** Все школы и отдельно — заблокированные. */
export async function getPlatformSchools() {
  const { supabase } = await requireSuper();
  const [schools, blocked] = await Promise.all([supabase.rpc("platform_schools"), supabase.rpc("platform_blocked")]);
  const error = schools.error ?? blocked.error;
  if (error) throw new Error(error.message);
  return {
    schools: schools.data as PlatformSchool[],
    blocked: new Set((blocked.data as { school_id: string }[]).map((row) => row.school_id)),
  };
}

/** Логотипы школ: та же публичная «вывеска», что на странице входа (без Pro свой логотип не отдаётся). */
export async function getSchoolLogos(slugs: string[]) {
  const { supabase } = await requireSuper();
  const rows = await Promise.all(slugs.map((slug) => supabase.rpc("get_school_public", { p_slug: slug })));
  return new Map(rows.flatMap(({ data }) => ((data ?? []) as School[]).map((school) => [school.slug, school] as const)));
}
