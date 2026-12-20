import { createClient } from "npm:@supabase/supabase-js@2";
import { json } from "../_shared/http.ts";
import { kinescopeWebhook } from "./handler.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): void;
};

// Без входа пользователя (verify_jwt = false): школу определяет секрет в адресе вебхука.
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Метод не поддерживается" }, 405);
  try {
    return await kinescopeWebhook(await req.text(), new URL(req.url).searchParams.get("s") ?? "", {
      env: (name) => Deno.env.get(name),
      adminClient: createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    });
  } catch (error) {
    console.error(error);
    // Не 2xx — Kinescope может повторить вебхук.
    return json({ error: "Внутренняя ошибка" }, 500);
  }
});
