import { LanguageSwitcher } from "@/components/app/language-switch";
import { getTranslations } from "next-intl/server";
import { useTranslations } from "next-intl";
import { TextField } from "@/components/app/fields";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { Logo } from "@/components/app/logo";
import { Card } from "@/components/ui/card";

async function openSchool(form: FormData) {
  "use server";
  const slug = String(form.get("slug") ?? "").trim().toLowerCase();
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return { error: (await getTranslations("Home"))("badSlug") };
  redirect(`/${slug}/login`);
}

export default function Home() {
  const t = useTranslations("Home");
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-overlay-300 flex-col justify-center gap-150 p-200">
      <Card className="flex flex-col gap-300 p-300">
        <Logo />
        <h1 className="text-heading-m">{t("title")}</h1>
        <ActionForm action={openSchool}>
          <TextField label={t("address")} hint={t("addressHint")} name="slug" prefix="uschool.app/" autoComplete="off" required />
          <SubmitButton className="grid">{t("continue")}</SubmitButton>
        </ActionForm>
      </Card>
      <LanguageSwitcher className="self-center bg-island" />
    </main>
  );
}
