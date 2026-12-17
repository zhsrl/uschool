"use server";

import { serverMessage } from "@/lib/server-messages";
import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/tenant";
import type { ActionResult } from "@/lib/types";

/** Принятие договора. Кто, что и когда принял, проверяет и записывает функция accept_agreement в базе. */
export async function acceptAgreement(slug: string, courseId: string, versionId: string, form: FormData): Promise<ActionResult> {
  const { supabase } = await requireMember(slug, `/${slug}/courses/${courseId}`);
  const t = await getTranslations("Courses");
  if (form.get("agree") !== "on") return { error: t("agreeRequired") };
  const { error } = await supabase.rpc("accept_agreement", {
    p_course: courseId,
    p_version: versionId,
    p_name: String(form.get("name") ?? ""),
  });
  if (error) {
    // US002 — база уже даёт готовый текст для пользователя.
    if (error.code === "US002") return { error: await serverMessage(error.message) };
    console.error("accept_agreement:", error.code, error.message);
    return { error: t("agreementFailed") };
  }
  revalidatePath(`/${slug}`, "layout");
  return { message: t("agreementDone") };
}
