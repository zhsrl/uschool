"use server";

import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/tenant";
import type { ActionResult } from "@/lib/types";

/** Своё имя. Права и длину проверяет функция set_my_name в базе. */
export async function saveMyName(slug: string, form: FormData): Promise<ActionResult> {
  const { school, supabase } = await requireMember(slug, `/${slug}/profile`);
  const t = await getTranslations("Profile");
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: t("enterName") };
  const { error } = await supabase.rpc("set_my_name", { p_school: school.id, p_name: name });
  if (error) {
    console.error("set_my_name:", error.code, error.message);
    return { error: t("nameFailed") };
  }
  revalidatePath(`/${slug}`, "layout");
  return { message: t("nameSaved") };
}
