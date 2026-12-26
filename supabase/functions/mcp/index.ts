import { createClient } from "npm:@supabase/supabase-js@2";
import { mcp } from "./handler.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): void;
};

// verify_jwt = false: на запрос без токена надо ответить 401 с адресом сервера входа, это делает handler.
Deno.serve(async (req) => {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const url = Deno.env.get("SUPABASE_URL")!;
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  return await mcp(req, {
    agent: true,
    token,
    env: (name) => Deno.env.get(name),
    userClient: createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      ...options,
      global: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    }),
    adminClient: createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options),
  });
});
