import { currentUser, type Deps, json, UUID } from "../_shared/http.ts";
import { kaspi, KaspiError, orderRef, type Payment, settle } from "../_shared/kaspi.ts";

/** Временная цена для школы из секрета KASPI_TEST_SCHOOL: проверить оплату настоящим платежом. */
const TEST_AMOUNT = 10;
const PLAN_NAMES: Record<string, string> = { lite: "Lite", pro: "Pro" };

/** «8 700 123-45-67» → «+77001234567»; не похоже на номер Казахстана — null. */
export function normalizePhone(value: unknown): string | null {
  const digits = typeof value === "string" ? value.replace(/\D/g, "") : "";
  if (digits.length === 10 && digits.startsWith("7")) return `+7${digits}`;
  if (digits.length === 11 && /^[78]7/.test(digits)) return `+7${digits.slice(1)}`;
  return null;
}

export async function billing(body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const user = await currentUser(deps);
  if (!user) return json({ error: "Требуется вход" }, 401);
  const schoolId = typeof body.schoolId === "string" && UUID.test(body.schoolId) ? body.schoolId : null;
  if (!schoolId) return json({ error: "Школа не найдена" }, 400);
  if (!deps.env("KASPI_API_KEY")) return json({ error: "Оплата пока не подключена" }, 503);
  if (body.action === "create") return create(body, schoolId, user.id, deps);
  if (body.action === "sync") return sync(schoolId, deps);
  return json({ error: "Неизвестное действие" }, 400);
}

async function create(body: Record<string, unknown>, schoolId: string, userId: string, deps: Deps) {
  const { adminClient } = deps;
  const phone = normalizePhone(body.phone);
  if (!phone) return json({ error: "Проверьте номер телефона" }, 400);
  const plan = String(body.plan);
  const term = String(body.term);

  const { data: school, error: schoolError } = await adminClient.from("schools").select("slug").eq("id", schoolId).maybeSingle();
  if (schoolError) throw schoolError;
  if (!school) return json({ error: "Школа не найдена" }, 404);

  // Права администратора и правила покупки проверяет база.
  const { data, error } = await adminClient.rpc("create_plan_payment", {
    p_school: schoolId,
    p_user: userId,
    p_plan: plan,
    p_term: term,
    p_phone: phone,
    p_test_amount: deps.env("KASPI_TEST_SCHOOL") === school.slug ? TEST_AMOUNT : null,
  });
  if (error?.code === "US001") return json({ error: error.message }, 409);
  if (error?.code === "42501") return json({ error: "Нет доступа" }, 403);
  if (error) throw error;
  const { order_id: order, amount } = data[0];

  const request = () =>
    kaspi<Payment>(deps, "/payments", {
      method: "POST",
      headers: { "X-Idempotency-Key": order },
      body: JSON.stringify({
        amount,
        payer_phone: phone,
        comment: `USchool: тариф ${PLAN_NAMES[plan]}, ${term === "year" ? "год" : "месяц"}, школа ${school.slug}`,
        merchant_order_id: orderRef(order),
      }),
    });

  let payment: Payment;
  try {
    // Сбой сети повторяем с тем же ключом идемпотентности: второй счёт не появится.
    payment = await request().catch((cause) => {
      if (cause instanceof KaspiError) throw cause;
      return request();
    });
  } catch (cause) {
    console.error(cause);
    const { error: failError } = await adminClient.rpc("settle_plan_payment", {
      p_order: order,
      p_payment_id: null,
      p_status: "failed",
      p_amount: null,
    });
    if (failError) console.error(failError);
    const rejected = cause instanceof KaspiError && cause.code === "KASPI_ERROR";
    return json(
      { error: rejected ? "Kaspi не принял счёт. Проверьте, что на этом номере есть Kaspi." : "Не удалось выставить счёт. Попробуйте позже." },
      502,
    );
  }
  await settle(deps, payment);
  return json({ ok: true });
}

/** Сверяет неоплаченные счета с Kaspi: на случай, если вебхук не дошёл. */
async function sync(schoolId: string, deps: Deps) {
  // Читаем от имени вызывающего: счета видит только администратор этой школы.
  const { data: pending, error } = await deps.userClient
    .from("plan_payments")
    .select("id, payment_id, created_at")
    .eq("school_id", schoolId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) throw error;

  for (const row of pending) {
    try {
      const payment = row.payment_id
        ? await kaspi<Payment>(deps, `/payments/${encodeURIComponent(row.payment_id)}`)
        : (await kaspi<{ data: Payment[] }>(deps, `/payments?merchant_order_id=${orderRef(row.id)}`)).data[0];
      if (payment) await settle(deps, payment);
      // Счёт так и не появился в Kaspi: функция прервалась между записью и запросом.
      else if (Date.now() - new Date(row.created_at).getTime() > 10 * 60_000) {
        const { error: failError } = await deps.adminClient.rpc("settle_plan_payment", {
          p_order: row.id,
          p_payment_id: null,
          p_status: "failed",
          p_amount: null,
        });
        if (failError) throw failError;
      }
    } catch (cause) {
      console.error(cause);
    }
  }
  return json({ ok: true });
}
