import { type Deps, json } from "../_shared/http.ts";
import { kaspi, type Payment, settle } from "../_shared/kaspi.ts";

/** X-Signature = «sha256=» + HMAC-SHA256 сырого тела. Сравнивает crypto.subtle.verify, без утечки по времени. */
async function signed(raw: string, header: string, secret: string) {
  const hex = header.match(/^sha256=([0-9a-f]{64})$/i)?.[1];
  if (!hex) return false;
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", bytes.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const signature = Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16));
  return crypto.subtle.verify("HMAC", key, signature, bytes.encode(raw));
}

export async function kaspiWebhook(raw: string, signature: string, deps: Pick<Deps, "adminClient" | "env">): Promise<Response> {
  const secret = deps.env("KASPI_WEBHOOK_SECRET");
  if (!secret || !deps.env("KASPI_API_KEY")) return json({ error: "Не настроено" }, 503);
  if (!(await signed(raw, signature, secret))) return json({ error: "Неверная подпись" }, 401);

  let id: unknown;
  try {
    id = JSON.parse(raw)?.payment_id;
  } catch {
    return json({ error: "Неверное тело" }, 400);
  }
  if (typeof id !== "string" || !id) return json({ ok: true });
  // Состояние берём у самого Kaspi, а не из тела: повторно присланное старое событие ничего не изменит.
  await settle(deps, await kaspi<Payment>(deps, `/payments/${encodeURIComponent(id)}`));
  return json({ ok: true });
}
