import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, Monitor, Smartphone, Tablet } from "lucide-react";
import { Section } from "@/components/app/section";
import { CardInset } from "@/components/ui/card";
import { describeDevice, type DeviceKind } from "@/lib/devices";
import { when } from "@/lib/progress";

export type LoginEvent = { ip: string | null; user_agent: string | null; created_at: string };

type Group = { key: string; title: string; kind?: DeviceKind; count: number; last: string; sub: string[] };

const icons = { desktop: Monitor, phone: Smartphone, tablet: Tablet };

/** События идут от новых к старым: первое событие группы — последнее появление. */
function group(events: LoginEvent[], keyOf: (e: LoginEvent) => string, titleOf: (e: LoginEvent) => string, subOf: (e: LoginEvent) => string, kindOf?: (e: LoginEvent) => DeviceKind) {
  const map = new Map<string, Group & { subs: Set<string> }>();
  for (const event of events) {
    const key = keyOf(event);
    const found = map.get(key);
    if (found) {
      found.count += 1;
      found.subs.add(subOf(event));
    } else {
      map.set(key, { key, title: titleOf(event), kind: kindOf?.(event), count: 1, last: event.created_at, sub: [], subs: new Set([subOf(event)]) });
    }
  }
  return [...map.values()].map(({ subs, ...rest }) => ({ ...rest, sub: [...subs].filter(Boolean) }));
}

function Details({ summary, groups, subLabel }: { summary: string; groups: Group[]; subLabel: string }) {
  const t = useTranslations("Logins");
  const locale = useLocale();
  return (
    <CardInset>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-150 rounded-200 text-label-m [&::-webkit-details-marker]:hidden">
          {summary}
          <ChevronDown aria-hidden="true" className="size-250 transition duration-200 ease-100 group-open:rotate-180" />
        </summary>
        <ul className="flex flex-col gap-100 pt-150">
          {groups.map((item) => {
            const Icon = item.kind ? icons[item.kind] : null;
            return (
              <li key={item.key} className="flex items-start gap-150 rounded-300 bg-sunken p-150">
                {Icon ? <Icon aria-hidden="true" className="mt-050 size-250 shrink-0 text-text-muted" /> : null}
                <div className="min-w-0 flex-1">
                  <p className="text-body-m wrap-break-word">{item.title}</p>
                  <p className="text-body-s text-text-muted">
                    {t("count", { count: item.count, date: when(item.last, locale) })}
                  </p>
                  {item.sub.length ? (
                    <p className="text-body-s wrap-break-word text-text-muted">
                      {subLabel}: {item.sub.join(", ")}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </details>
    </CardInset>
  );
}

/** С каких адресов и устройств студент заходил в аккаунт. */
export function StudentLogins({ events, failed }: { events: LoginEvent[]; failed: boolean }) {
  const t = useTranslations("Logins");
  const device = (e: LoginEvent) => describeDevice(e.user_agent).label || t("unknownDevice");
  const ips = group(events, (e) => e.ip ?? "—", (e) => e.ip ?? t("unknownAddress"), device);
  const devices = group(
    events,
    device,
    device,
    (e) => e.ip ?? "",
    (e) => describeDevice(e.user_agent).kind,
  );
  return (
    <Section title={t("title")} description={t("description")}>
      {failed ? <p className="text-body-m text-text-muted">{t("failed")}</p> : null}
      {events.length ? (
        <div className="flex flex-col gap-100">
          <Details summary={t("fromAddresses", { n: ips.length })} groups={ips} subLabel={t("devices")} />
          <Details summary={t("fromDevices", { n: devices.length })} groups={devices} subLabel={t("addresses")} />
        </div>
      ) : (
        <p className="text-body-m text-text-muted">{t("empty")}</p>
      )}
    </Section>
  );
}
