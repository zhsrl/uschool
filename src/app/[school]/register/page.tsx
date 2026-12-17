import { LanguageSwitcher } from "@/components/app/language-switch";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { TextField } from "@/components/app/fields";
import { SchoolLogo } from "@/components/app/logo";
import { Card } from "@/components/ui/card";
import { register } from "@/lib/auth-actions";
import { getViewer } from "@/lib/tenant";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("registerTitle") };
}

export default async function RegisterPage({ params }: PageProps<"/[school]/register">) {
  const { school: slug } = await params;
  const { school, membership } = await getViewer(slug);
  if (membership) redirect(`/${slug}/courses`);
  const t = await getTranslations("Auth");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-overlay-300 flex-col justify-center gap-150 p-200">
      <Card className="flex flex-col gap-300 p-300">
        <SchoolLogo school={school} />
        <div className="flex flex-col gap-050">
          <h1 className="text-heading-m">{t("registerTitle")}</h1>
          <p className="text-body-m text-text-muted">{t("codeFromAdmin")}</p>
        </div>
        <ActionForm action={register.bind(null, slug)}>
          <TextField label={t("email")} name="email" type="email" autoComplete="email" required />
          <TextField label={t("password")} hint={t("min8")} name="password" type="password" autoComplete="new-password" minLength={8} required />
          <TextField label={t("code")} hint={t("codeHint")} name="code" autoComplete="off" autoCapitalize="characters" maxLength={9} required />
          <SubmitButton className="grid">{t("register")}</SubmitButton>
          <a href={`/${slug}/login`} className="text-body-s text-text-muted underline">
            {t("haveAccount")}
          </a>
        </ActionForm>
      </Card>
      <LanguageSwitcher className="self-center bg-island" />
    </main>
  );
}
