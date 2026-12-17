import type { BadgeTone } from "@/components/ui/badge";
import { formatDay } from "@/lib/schedule";
import type { PlatformSchool } from "@/lib/types";
import type { Locale } from "@/i18n/config";
import type { useTranslations } from "next-intl";

type T = ReturnType<typeof useTranslations<"Super">>;

export const PLAN_NAMES = { lite: "Lite", pro: "Pro", white_label: "White-label" };

export function planText(school: PlatformSchool, t: T, locale: Locale) {
  if (!school.plan) return t("noPlan");
  const until = school.paid_until ? t("until", { date: formatDay(school.paid_until, locale) }) : t("forever");
  return `${PLAN_NAMES[school.plan]}${school.is_trial ? ` ${t("trialMark")}` : ""}, ${until}`;
}

export function schoolStatus(school: PlatformSchool, blocked: boolean, t: T): { label: string; tone: BadgeTone } {
  if (blocked) return { label: t("blocked"), tone: "error" };
  if (school.state === "expired") return { label: t("expired"), tone: "warning" };
  if (school.state === "grace") return { label: t("grace"), tone: "warning" };
  return { label: t("working"), tone: "success" };
}
