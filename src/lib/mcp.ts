import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Адрес, который человек вставляет в Claude или ChatGPT. */
export const mcpUrl = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mcp`;

// Клиенты MCP регистрируются сами, поэтому название приложения подделать можно, а адрес возврата — нет:
// разрешаем только Claude, ChatGPT и программы на этом же компьютере (Claude Code).
const HOSTS = ["claude.ai", "claude.com", "chatgpt.com", "chat.openai.com"];

export function trustedRedirect(uri: string): boolean {
  try {
    const url = new URL(uri);
    if (url.protocol === "http:") return url.hostname === "localhost" || url.hostname === "127.0.0.1";
    return url.protocol === "https:" && HOSTS.includes(url.hostname);
  } catch {
    return false;
  }
}

/** Школы, где вошедший — администратор или сотрудник и подключение ИИ входит в тариф. */
export async function agentSchools(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<string[]> {
  const { data } = await supabase
    .from("school_memberships")
    .select("school_id, schools(name)")
    .eq("user_id", userId)
    .eq("is_active", true)
    .in("role", ["admin", "staff"]);
  const rows = (data ?? []) as unknown as { school_id: string; schools: { name: string } }[];
  // school_usage пуст у приостановленной школы и при несменённом временном пароле.
  const usage = await Promise.all(rows.map((row) => supabase.rpc("school_usage", { p_school: row.school_id }).maybeSingle<{ has_pro: boolean }>()));
  return rows.filter((_, i) => usage[i].data?.has_pro).map((row) => row.schools.name);
}
