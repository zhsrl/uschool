// Общий код функций. Без внешних импортов: клиенты Supabase передаются снаружи (так обработчики тестируются в Node).

// deno-lint-ignore no-explicit-any
export type Client = any;

export type Deps = {
  userClient: Client; // от имени вызывающего: действуют RLS
  adminClient: Client; // service_role: только после проверки прав
  token: string;
  env: (name: string) => string | undefined;
  agent?: boolean; // true ставит только функция mcp: остальные функции токен агента не принимают
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Токен выдан через OAuth ИИ-приложению: в нём есть client_id. Подпись здесь не проверяется — это делает getUser. */
export function isAgentToken(token: string): boolean {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return Boolean(JSON.parse(atob(payload)).client_id);
  } catch {
    return false;
  }
}

export async function currentUser(deps: Deps): Promise<{ id: string } | null> {
  if (!deps.token || (!deps.agent && isAgentToken(deps.token))) return null;
  const { data, error } = await deps.userClient.auth.getUser(deps.token);
  return error ? null : data.user;
}
