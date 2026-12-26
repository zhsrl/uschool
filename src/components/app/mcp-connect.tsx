import { Unplug } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { ConfirmButton } from "@/components/app/admin-controls";
import { CopyCode } from "@/components/app/copy-code";
import { Section } from "@/components/app/section";
import type { Locale } from "@/i18n/config";
import { disconnectAgent } from "@/lib/auth-actions";
import { mcpUrl } from "@/lib/mcp";
import { formatDay } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

/** «Подключить ИИ»: адрес для Claude и ChatGPT и то, что уже подключено к аккаунту вошедшего. */
export async function McpConnect({ schoolId }: { schoolId: string }) {
  const t = await getTranslations("McpConnect");
  const supabase = await createClient();
  const [{ data: usage }, { data: grants }] = await Promise.all([
    supabase.rpc("school_usage", { p_school: schoolId }).maybeSingle<{ has_pro: boolean }>(),
    // Пока OAuth-сервер не включён, запрос вернёт ошибку — тогда подключений просто нет.
    supabase.auth.oauth.listGrants(),
  ]);
  const locale = (await getLocale()) as Locale;

  return (
    <Section collapsible title={t("title")} description={t("description")}>
      {usage?.has_pro ? (
        <div>
          <CopyCode code={mcpUrl()} label={t("copy")} />
        </div>
      ) : (
        <p className="text-body-m text-text-muted">{t("pro")}</p>
      )}
      <div className="flex flex-col gap-100">
        <h3 className="text-label-m">{t("connected")}</h3>
        {grants?.length ? (
          <ul className="flex flex-col gap-100">
            {grants.map(({ client, granted_at }) => (
              <li key={client.id} className="flex flex-wrap items-center justify-between gap-100 rounded-300 bg-canvas p-150">
                <span className="flex min-w-0 flex-col gap-050">
                  <span className="truncate text-body-m">{client.name}</span>
                  <span className="text-body-s text-text-muted">{t("since", { date: formatDay(granted_at, locale) })}</span>
                </span>
                <ConfirmButton
                  label={t("disconnect")}
                  title={t("disconnectTitle", { app: client.name })}
                  description={t("disconnectText")}
                  action={disconnectAgent.bind(null, client.id)}
                  variant="secondary"
                  icon={<Unplug />}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-s text-text-muted">{t("none")}</p>
        )}
      </div>
    </Section>
  );
}
