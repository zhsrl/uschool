import { createClient } from "npm:@supabase/supabase-js@2";
import { json } from "../_shared/http.ts";
import { accessWebhook } from "./handler.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): void;
};

// Без входа пользователя (verify_jwt = false): вызывающего подтверждает API-ключ школы в заголовке Authorization.
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Метод не поддерживается" }, 405);
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  try {
    return await accessWebhook(await req.text(), token, {
      env: (name) => Deno.env.get(name),
      adminClient: createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    });
  } catch (error) {
    console.error(error);
    return json({ error: "Внутренняя ошибка" }, 500);
  }
});
