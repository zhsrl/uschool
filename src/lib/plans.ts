// Общий модуль без "use client": цены читают и серверный PlanTab, и клиентский PlanCards.
type Term = "month" | "year";

/** Подписи цен. Списывается цена из базы (private.plan_price): менять вместе с ней. */
export const PRICES: Record<"lite" | "pro", Record<Term, { price: string; caption: "monthly" | "liteYear" | "proYear" }>> = {
  lite: {
    month: { price: "9 990 ₸", caption: "monthly" },
    year: { price: "119 880 ₸", caption: "liteYear" },
  },
  pro: {
    month: { price: "19 990 ₸", caption: "monthly" },
    year: { price: "167 916 ₸", caption: "proYear" },
  },
};
