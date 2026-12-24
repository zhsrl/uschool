import { getTranslations } from "next-intl/server";
import { LinkButton, TextField } from "@/components/app/fields";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { SchoolLogo } from "@/components/app/logo";
import { Card } from "@/components/ui/card";
import { setPassword } from "@/lib/auth-actions";
import { getViewer } from "@/lib/tenant";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("newPasswordTitle") };
}

export default async function SetPasswordPage({ params }: PageProps<"/[school]/set-password">) {
  const { school: slug } = await params;
  const { user, school, membership, mustChangePassword } = await getViewer(slug);
  if (!user) redirect(`/${slug}/login`);
  const t = await getTranslations("Auth");
  const tCommon = await getTranslations("Common");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-overlay-300 flex-col justify-center gap-150 p-200">
      {/* Ссылка, а не history.back(): по приглашению из письма страницу открывают без истории. */}
      {mustChangePassword ? null : (
        <div>
          <LinkButton
            href={membership?.role === "admin" ? `/${slug}/admin?tab=settings` : membership?.role === "staff" ? `/${slug}/admin/settings` : `/${slug}/courses`}
            variant="ghost"
            size="s"
            direction="back"
          >
            {t("back")}
          </LinkButton>
        </div>
      )}
      <Card className="flex flex-col gap-300 p-300">
        <SchoolLogo school={school} />
        <h1 className="text-heading-m">{t("newPasswordTitle")}</h1>
        {mustChangePassword ? (
          <p className="text-body-m text-text-muted">{t("changeInitial")}</p>
        ) : null}
        <ActionForm action={setPassword.bind(null, slug)}>
          <TextField label={t("password")} hint={mustChangePassword ? t("min8NotInitial") : t("min8")} name="password" type="password" autoComplete="new-password" required />
          <TextField label={t("repeatPassword")} name="confirm" type="password" autoComplete="new-password" required />
          <SubmitButton className="grid">{tCommon("save")}</SubmitButton>
        </ActionForm>
      </Card>
    </main>
  );
}
