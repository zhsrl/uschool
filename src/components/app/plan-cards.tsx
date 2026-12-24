"use client";

import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { useState } from "react";
import { PlanCheckout } from "@/components/app/plan-checkout";
import { PlanRequest } from "@/components/app/plan-request";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PRICES } from "@/lib/plans";
import type { ActionResult, Plan } from "@/lib/types";

type Term = "month" | "year";
type Paid = "lite" | "pro";

type Feature =
  | "f100" | "f3" | "fPromo" | "fUnlimited" | "fLogo" | "fCertificate" | "fAgreement" | "fSite" | "fMaterials" | "fAllPro" | "fNoBrand" | "fDomain";

const PLANS: { id: Plan; name: string; about: "liteAbout" | "proAbout" | "wlAbout"; features: { text: Feature; soon?: boolean }[] }[] = [
  {
    id: "lite",
    name: "Lite",
    about: "liteAbout",
    features: [{ text: "f100" }, { text: "f3" }, { text: "fPromo" }],
  },
  {
    id: "pro",
    name: "Pro",
    about: "proAbout",
    features: [
      { text: "fUnlimited" },
      { text: "fLogo" },
      { text: "fCertificate" },
      { text: "fAgreement" },
      { text: "fSite", soon: true },
      { text: "fMaterials", soon: true },
    ],
  },
  {
    id: "white_label",
    name: "White-label",
    about: "wlAbout",
    features: [{ text: "fAllPro" }, { text: "fNoBrand", soon: true }, { text: "fDomain", soon: true }],
  },
];

/** Три тарифа с переключателем срока. Выделен только Pro: рамкой, фоном и главной кнопкой. */
export function PlanCards({
  school,
  pay,
  blocked,
  notes,
  highlight,
}: {
  school: string;
  pay: Record<Paid, (form: FormData) => Promise<ActionResult>>;
  blocked: Record<Paid, string | undefined>;
  notes: Record<Paid, string | undefined>;
  /** Главная кнопка на карточке Pro; выключается, когда на экране уже есть «Продлить подписку». */
  highlight: boolean;
}) {
  const t = useTranslations("Plan");
  const [term, setTerm] = useState<Term>("month");
  return (
    <Tabs value={term} onValueChange={(value) => setTerm(value as Term)} className="flex flex-col gap-200 pt-150">
      <div className="flex flex-wrap items-center justify-between gap-150">
        <h2 className="text-heading-s">{t("plans")}</h2>
        <TabsList aria-label={t("termLabel")} className="bg-island [&_.indicator]:bg-primary">
          <TabsTrigger value="month" className="data-[state=active]:text-on-primary">
            {t("monthTab")}
          </TabsTrigger>
          <TabsTrigger value="year" className="data-[state=active]:text-on-primary">
            {t("yearTab")}
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value={term}>
        <ul className="grid gap-150 bp-300:grid-cols-3">
          {PLANS.map((plan) => {
            const featured = plan.id === "pro";
            const price = plan.id === "white_label" ? { price: "399 990 ₸", caption: "discussPrice" as const } : PRICES[plan.id][term];
            return (
              <li
                key={plan.id}
                className={`flex flex-col gap-200 rounded-400 p-250 ${
                  featured ? "border-2 border-text-subtle bg-linear-to-br from-sunken to-island" : "border border-sunken bg-island"
                }`}
              >
                <div className="flex min-h-300 items-center justify-between gap-100">
                  <h3 className="text-title-m text-text-muted">{plan.name}</h3>
                  {featured && term === "year" ? (
                    <Badge tone="info" icon={false}>
                      {t("discount")}
                    </Badge>
                  ) : null}
                </div>
                <div className="flex flex-col gap-100">
                  <p className="flex flex-wrap items-baseline gap-x-050">
                    <span className="text-heading-m tabular-nums">{price.price}</span>
                    {plan.id === "white_label" ? null : <span className="text-body-s text-text-muted">/ {term === "year" ? t("year") : t("month")}</span>}
                  </p>
                  <p className="text-body-s text-text-muted tabular-nums">{t(price.caption)}</p>
                  <p className="text-body-s text-text-muted">{t(plan.about)}</p>
                </div>
                <div className="flex flex-col">
                  {plan.id === "white_label" ? (
                    <PlanRequest label={t("discuss")} message={t("interestMessage", { plan: plan.name, school })} />
                  ) : (
                    <PlanCheckout
                      label={t("choose")}
                      variant={featured && highlight ? "primary" : "secondary"}
                      title={t("planName", { name: plan.name })}
                      prices={PRICES[plan.id]}
                      defaultTerm={term}
                      note={notes[plan.id]}
                      blocked={blocked[plan.id]}
                      action={pay[plan.id]}
                    />
                  )}
                </div>
                <ul className="flex flex-col gap-150">
                  {plan.features.map((feature) => (
                    <li key={feature.text} className="flex items-start gap-100 text-body-s">
                      <Check aria-hidden="true" className="size-200 shrink-0 text-text-muted" />
                      <span className="min-w-0 flex-1">
                        {t(feature.text)}
                        {feature.soon ? <span className="text-text-muted"> {t("soon")}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </TabsContent>
    </Tabs>
  );
}
