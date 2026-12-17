import { serverMessage } from "@/lib/server-messages";
import "server-only";
import { FunctionsHttpError, type SupabaseClient } from "@supabase/supabase-js";

export async function invoke<T>(supabase: SupabaseClient, name: string, body: object): Promise<T | { error: string }> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data as T;
  if (error instanceof FunctionsHttpError) {
    const payload = await error.context.json().catch(() => null);
    if (payload?.error) return { error: await serverMessage(payload.error) };
  }
  console.error(name, error);
  return { error: await serverMessage("Сервис временно недоступен") };
}
