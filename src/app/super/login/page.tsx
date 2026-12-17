import { LanguageSwitcher } from "@/components/app/language-switch";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { superSignIn, superSignOut } from "@/app/super/actions";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { TextField } from "@/components/app/fields";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getSuperViewer } from "@/lib/super";

export default async function SuperLoginPage() {
  const { user, isSuper } = await getSuperViewer();
  if (isSuper) redirect("/super");
  const t = await getTranslations("Super");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-overlay-300 flex-col justify-center gap-150 p-200">
      <Card className="flex flex-col gap-300 p-300">
        <h1 className="text-heading-m">{t("panel")}</h1>
        {!user ? (
          <ActionForm action={superSignIn}>
            <TextField label="Email" name="email" type="email" autoComplete="username" required />
            <TextField label={t("password")} name="password" type="password" autoComplete="current-password" required />
            <SubmitButton className="grid">{t("signIn")}</SubmitButton>
          </ActionForm>
        ) : (
          <>
            <Alert tone="warning" title={t("noAccess", { email: user.email ?? "" })} />
            <form action={superSignOut}>
              <Button type="submit" variant="ghost">
                {t("otherAccount")}
              </Button>
            </form>
          </>
        )}
      </Card>
      <LanguageSwitcher className="self-center bg-island" />
    </main>
  );
}
