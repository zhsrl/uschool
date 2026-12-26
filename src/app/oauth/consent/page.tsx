import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { ConsentButtons } from "@/components/app/consent-buttons";
import { TextField } from "@/components/app/fields";
import { LanguageSwitcher } from "@/components/app/language-switch";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { agentSchools, trustedRedirect } from "@/lib/mcp";
import { createClient } from "@/lib/supabase/server";
import { consentSignIn, consentSignOut } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("McpConsent");
  return { title: t("title") };
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-overlay-300 flex-col justify-center gap-150 p-200">
      <Card className="flex flex-col gap-300 p-300">
        <h1 className="text-heading-m">{title}</h1>
        {children}
      </Card>
      <LanguageSwitcher className="self-center bg-island" />
    </main>
  );
}

/** Сюда Supabase отправляет человека, когда Claude или ChatGPT просят доступ: войти и разрешить. */
export default async function ConsentPage({ searchParams }: PageProps<"/oauth/consent">) {
  const { authorization_id: id } = await searchParams;
  const t = await getTranslations("McpConsent");
  if (typeof id !== "string" || !id) {
    return (
      <Shell title={t("title")}>
        <Alert tone="warning" title={t("expired")} />
      </Shell>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const tAuth = await getTranslations("Auth");
    return (
      <Shell title={t("title")}>
        <p className="text-body-m text-text-muted">{t("signInHint")}</p>
        <ActionForm action={consentSignIn.bind(null, id)}>
          <TextField label={tAuth("email")} name="email" type="email" autoComplete="username" required />
          <TextField label={tAuth("password")} name="password" type="password" autoComplete="current-password" required />
          <SubmitButton className="grid">{tAuth("signIn")}</SubmitButton>
        </ActionForm>
      </Shell>
    );
  }

  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
  if (error || !data) {
    return (
      <Shell title={t("title")}>
        <Alert tone="warning" title={t("expired")} />
      </Shell>
    );
  }
  // Уже разрешал раньше: Supabase сразу даёт адрес возврата — проверяем и его.
  if (!("authorization_id" in data)) {
    if (trustedRedirect(data.redirect_url)) redirect(data.redirect_url);
    return (
      <Shell title={t("title")}>
        <Alert tone="error" title={t("untrusted")} />
      </Shell>
    );
  }

  const trusted = trustedRedirect(data.redirect_uri);
  const schools = await agentSchools(supabase, user.id);
  const host = URL.canParse(data.redirect_uri) ? new URL(data.redirect_uri).host : data.redirect_uri;

  return (
    <Shell title={t("title")}>
      <div className="flex min-w-0 flex-col gap-100">
        <p className="text-body-m break-words">{t("request", { app: data.client.name, host })}</p>
        <p className="text-body-s text-text-muted break-words">{t("account", { email: user.email ?? "" })}</p>
      </div>
      {!trusted ? (
        <Alert tone="error" title={t("untrusted")} />
      ) : !schools.length ? (
        <Alert tone="warning" title={t("noSchool")} />
      ) : (
        <div className="flex flex-col gap-100 rounded-300 bg-canvas p-150 text-body-s">
          <p className="text-label-m">{t("schools", { list: schools.join(", ") })}</p>
          <p>{t("can")}</p>
          <p className="text-text-muted">{t("cannot")}</p>
          <p className="text-text-muted">{t("privacy")}</p>
        </div>
      )}
      <ConsentButtons authorizationId={id} canApprove={trusted && schools.length > 0} />
      <form action={consentSignOut.bind(null, id)} className="grid">
        <Button type="submit" variant="ghost">
          {t("otherAccount")}
        </Button>
      </form>
    </Shell>
  );
}
