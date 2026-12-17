import { DATE_LOCALES, daysLeft, formatDay } from "@/lib/schedule";
import { useLocale, useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { PaymentWatch } from "@/components/app/payment-watch";
import { PlanCards } from "@/components/app/plan-cards";
import { PlanCheckout } from "@/components/app/plan-checkout";
import { PlanRequest } from "@/components/app/plan-request";
import { Section } from "@/components/app/section";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { PRICES } from "@/lib/plans";
import type { ActionResult, Plan, PlanPayment, PlanUsage } from "@/lib/types";

const NAMES: Record<Plan, string> = { lite: "Lite", pro: "Pro", white_label: "White-label" };

/** За сколько дней до конца срока появляется кнопка продления. */
const RENEW_DAYS = 3;

const STATUS: Record<PlanPayment["status"], { label: "pending" | "completed" | "overdue" | "failed" | "cancelled" | "refunded"; tone: "success" | "warning" | "error" | "info" }> = {
  pending: { label: "pending", tone: "warning" },
  completed: { label: "completed", tone: "success" },
  expired: { label: "overdue", tone: "error" },
  failed: { label: "failed", tone: "error" },
  cancelled: { label: "cancelled", tone: "error" },
  refunded: { label: "refunded", tone: "info" },
};

/** Вкладка «Тариф»: что подключено, до какого срока и чем отличаются тарифы. Расход лимитов — только у Lite. */
export function PlanTab({
  usage,
  school,
  payments,
  pay,
  sync,
}: {
  usage: PlanUsage | null;
  school: string;
  payments: PlanPayment[];
  pay: Record<"lite" | "pro", (form: FormData) => Promise<ActionResult>>;
  sync: () => Promise<void>;
}) {
  const t = useTranslations("Plan");
  const locale = useLocale();
  if (!usage) {
    return (
      <Section title={t("title")}>
        <EmptyState size="s" tone="error" title={t("loadFailed")} description={t("refresh")} icon={<CircleAlert />} />
      </Section>
    );
  }
  const name = NAMES[usage.plan];
  const until = usage.paid_until ? formatDay(usage.paid_until, locale) : null;
  const left = usage.paid_until ? daysLeft(usage.paid_until) : null;
  const renew = left !== null && left <= RENEW_DAYS;
  const limited = usage.plan === "lite";

  // Те же правила проверяет база (create_plan_payment); здесь — чтобы объяснить до ввода номера.
  const blocked = (plan: "lite" | "pro") => {
    if (usage.plan === "white_label") return t("whiteLabelRenew");
    if (!usage.paid_until) return t("perpetual");
    if (plan === "lite" && usage.plan === "pro" && !usage.is_trial && left! > RENEW_DAYS) {
      return t("liteLater");
    }
  };
  const note = (plan: "lite" | "pro") => {
    if (left === null || left <= 0) return;
    if (usage.is_trial) return t("trialCarry");
    if (usage.plan === "lite" && plan === "pro") return t("liteCarry");
  };
  const checkout = (plan: "lite" | "pro", label: string, variant?: "primary" | "secondary") => (
    <PlanCheckout
      label={label}
      variant={variant}
      title={t("planName", { name: plan === "pro" ? "Pro" : "Lite" })}
      prices={PRICES[plan]}
      note={note(plan)}
      blocked={blocked(plan)}
      action={pay[plan]}
    />
  );

  return (
    <>
      <Section
        title={t("yourPlan", { name })}
        description={until ? t(usage.is_trial ? "trialUntil" : "paidUntil", { date: until }) : t("noLimit")}
        action={
          <Badge tone={usage.state === "active" ? "success" : usage.state === "grace" ? "warning" : "error"}>
            {t(usage.state === "expired" ? "expired" : usage.state === "grace" ? "grace" : usage.is_trial ? "trial" : "active")}
          </Badge>
        }
      >
        {limited || renew ? (
          <>
            {usage.state === "expired" ? (
              <Alert tone="error" title={t("expiredTitle")}>
                {t("expiredText")}
              </Alert>
            ) : usage.state === "grace" ? (
              <Alert tone="warning" title={t("graceTitle")}>
                {t("graceText")}
              </Alert>
            ) : renew ? (
              <Alert tone="warning" title={left! > 0 ? t("daysLeft", { days: left! }) : t("endsToday")}>
                {t("renewText")}
              </Alert>
            ) : null}
            {limited ? (
              <>
                <Usage label={t("students")} value={usage.students} limit={usage.student_limit!} />
                <Usage label={t("courses")} value={usage.courses} limit={usage.course_limit!} />
              </>
            ) : null}
            {renew ? (
              <div>
                {usage.plan === "white_label" ? (
                  <PlanRequest
                    label={t("renew")}
                    variant="primary"
                    message={t("renewMessage", { plan: name, school })}
                  />
                ) : (
                  checkout(usage.plan, t("renew"), "primary")
                )}
              </div>
            ) : null}
          </>
        ) : null}
      </Section>
      <PlanCards
        school={school}
        pay={pay}
        blocked={{ lite: blocked("lite"), pro: blocked("pro") }}
        notes={{ lite: note("lite"), pro: note("pro") }}
        highlight={!renew}
      />
      {payments.length ? (
        <Section title={t("history")}>
          <ul className="flex flex-col gap-100">
            {payments.map((payment) => (
              <li key={payment.id} className="flex flex-wrap items-center justify-between gap-100 rounded-300 bg-canvas p-200">
                <div className="flex flex-col gap-050">
                  <p className="text-label-m tabular-nums">
                    {payment.plan === "pro" ? "Pro" : "Lite"}, {payment.term === "year" ? t("year") : t("month")} —{" "}
                    {payment.amount.toLocaleString(DATE_LOCALES[locale])} ₸
                  </p>
                  <p className="text-body-s text-text-muted">
                    {formatDay(payment.created_at, locale)} · {payment.phone}
                  </p>
                </div>
                <Badge tone={STATUS[payment.status].tone}>{t(STATUS[payment.status].label)}</Badge>
              </li>
            ))}
          </ul>
          {payments.some((payment) => payment.status === "pending") ? <PaymentWatch sync={sync} /> : null}
        </Section>
      ) : null}
    </>
  );
}

function Usage({ label, value, limit }: { label: string; value: number; limit: number }) {
  const t = useTranslations("Plan");
  return <Progress label={label} value={value} max={limit} valueLabel={t("usage", { value, limit })} />;
}
