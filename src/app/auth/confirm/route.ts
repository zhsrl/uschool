import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Ссылки из писем-приглашений и восстановления пароля. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  // next приходит полным URL: берём только путь вида /школа/set-password
  const next = new URL(params.get("next") ?? "/", request.url).pathname;
  const path = /^\/[a-z0-9-]+\/set-password$/.test(next) ? next : "/";

  if (tokenHash && (type === "invite" || type === "recovery")) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) redirect(path);
  }
  redirect(path === "/" ? "/" : path.replace(/set-password$/, "login?error=link"));
}
