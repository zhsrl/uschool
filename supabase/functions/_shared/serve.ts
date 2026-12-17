import { createClient } from "npm:@supabase/supabase-js@2";
import { type Deps, json } from "./http.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): void;
};

export function serve(handler: (body: Record<string, unknown>, deps: Deps) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method !== "POST") return json({ error: "Метод не поддерживается" }, 405);
    // Токена может не быть: с ключом sb_publishable_… клиент не шлёт Authorization, а регистрация по коду
    // идёт без входа. Кому нужен пользователь, тот вызывает currentUser (без токена он вернёт null).
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const url = Deno.env.get("SUPABASE_URL")!;
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    try {
      return await handler(await req.json(), {
        token,
        env: (name) => Deno.env.get(name),
        userClient: createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
          ...options,
          global: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        }),
        adminClient: createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options),
      });
    } catch (error) {
      console.error(error);
      return json({ error: "Внутренняя ошибка" }, 500);
    }
  });
}
