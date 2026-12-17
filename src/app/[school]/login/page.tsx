import { LanguageSwitcher } from "@/components/app/language-switch";
import { getTranslations } from "next-intl/server";
import { TextField } from "@/components/app/fields";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { SchoolLogo } from "@/components/app/logo";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requestPasswordReset, signIn, signOut } from "@/lib/auth-actions";
import { getViewer, safeNext } from "@/lib/tenant";

const emailEnabled = process.env.NEXT_PUBLIC_EMAIL_ENABLED === "true";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("signInTitle") };
}

export default async function LoginPage({ params, searchParams }: PageProps<"/[school]/login">) {
  const { school: slug } = await params;
  const query = await searchParams;
  const t = await getTranslations("Auth");
  const { school, user, membership, mustChangePassword, blocked } = await getViewer(slug);
  const next = safeNext(slug, query.next);
  if (membership && !blocked) redirect(mustChangePassword ? `/${slug}/set-password` : (next ?? `/${slug}/courses`));
  const forgot = emailEnabled && query.forgot !== undefined;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-overlay-300 flex-col justify-center gap-150 p-200">
      <Card className="flex flex-col gap-300 p-300">
        <SchoolLogo school={school} />
        <h1 className="text-heading-m">{school.name}</h1>
        {query.error === "link" ? <Alert tone="warning" title={t("linkExpired")} /> : null}
        {user ? (
          <>
            <Alert
              tone="warning"
              title={blocked && membership ? t("schoolSuspended") : t("noAccess", { email: user.email ?? "" })}
            />
            <form action={signOut.bind(null, slug)}>
              <Button type="submit">{t("otherAccount")}</Button>
            </form>
          </>
        ) : forgot ? (
          <ActionForm action={requestPasswordReset.bind(null, slug)}>
            <TextField label={t("email")} name="email" type="email" autoComplete="email" required />
            <SubmitButton>{t("sendLink")}</SubmitButton>
            <a href={`/${slug}/login`} className="text-body-s text-text-muted underline">
              {t("backToSignIn")}
            </a>
          </ActionForm>
        ) : (
          <ActionForm action={signIn.bind(null, slug)}>
            <input type="hidden" name="next" value={next ?? ""} />
            <TextField label={t("email")} name="email" type="email" autoComplete="username" required />
            <TextField label={t("password")} name="password" type="password" autoComplete="current-password" required />
            <SubmitButton className="grid">{t("signIn")}</SubmitButton>
            {emailEnabled ? (
              <a href={`/${slug}/login?forgot`} className="text-body-s text-text-muted underline">
                {t("forgot")}
              </a>
            ) : null}
            <p className="text-body-s text-text-muted">
              {t("noAccount")}{" "}
              <a href={`/${slug}/register`} className="underline">
                {t("registerByCode")}
              </a>
            </p>
          </ActionForm>
        )}
      </Card>
      <LanguageSwitcher className="self-center bg-island" />
    </main>
  );
}
