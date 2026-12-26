"use server";

import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { agentSchools, trustedRedirect } from "@/lib/mcp";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const page = (id: string) => `/oauth/consent?authorization_id=${encodeURIComponent(id)}`;

export async function consentSignIn(authorizationId: string, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error) return { error: (await getTranslations("Auth"))(error.status === 429 ? "tooMany" : "badCredentials") };
  redirect(page(authorizationId));
}

export async function consentSignOut(authorizationId: string) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect(page(authorizationId));
}

/** Решение принимаем только после повторной проверки: кто вошёл, куда вернёт и есть ли у него школа. */
export async function decide(authorizationId: string, approve: boolean): Promise<ActionResult> {
  const t = await getTranslations("McpConsent");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(page(authorizationId));
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
  if (error || !data) return { error: t("expired") };
  if (!("authorization_id" in data)) redirect(page(authorizationId));
  if (approve && (!trustedRedirect(data.redirect_uri) || !(await agentSchools(supabase, user.id)).length)) return { error: t("refused") };
  const options = { skipBrowserRedirect: true };
  const result = approve
    ? await supabase.auth.oauth.approveAuthorization(authorizationId, options)
    : await supabase.auth.oauth.denyAuthorization(authorizationId, options);
  if (result.error || !result.data) return { error: t("expired") };
  redirect(result.data.redirect_url);
}
