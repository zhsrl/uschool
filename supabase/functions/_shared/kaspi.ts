// Обращения к Kaspi Pay API и применение платежа. Ключ живёт только в секретах функций.
import type { Deps } from "./http.ts";

export type Payment = { payment_id: string; status: string; amount: number; merchant_order_id: string | null };

/** Метка наших счетов: касса может обслуживать и другие продукты. */
const PREFIX = "uschool-";
export const orderRef = (orderId: string) => `${PREFIX}${orderId}`;
const orderId = (ref: string | null) =>
  ref?.startsWith(PREFIX) && /^[0-9a-f-]{36}$/i.test(ref.slice(PREFIX.length)) ? ref.slice(PREFIX.length) : null;

export class KaspiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function kaspi<T>(deps: Pick<Deps, "env">, path: string, init: RequestInit = {}): Promise<T> {
  const base = deps.env("KASPI_API_URL") ?? "https://113-30-191-19.sslip.io/v2";
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${deps.env("KASPI_API_KEY")}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new KaspiError(res.status, body?.error ?? "", body?.message ?? `HTTP ${res.status}`);
  return body as T;
}

/** Переносит состояние платежа в базу. Чужие платежи пропускает. */
export async function settle(deps: Pick<Deps, "adminClient">, payment: Payment): Promise<void> {
  const order = orderId(payment.merchant_order_id);
  if (!order) return;
  const { error } = await deps.adminClient.rpc("settle_plan_payment", {
    p_order: order,
    p_payment_id: payment.payment_id,
    p_status: payment.status,
    p_amount: payment.amount,
  });
  if (error) throw error;
}
