import { ChevronRight, KeyRound, Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { AreaField, TextField } from "@/components/app/fields";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { CopyLink } from "@/components/app/copy-link";
import { ImageField } from "@/components/app/image-field";
import { LanguageSection } from "@/components/app/language-switch";
import { McpConnect } from "@/components/app/mcp-connect";
import { PlanTab } from "@/components/app/plan-tab";
import { Section } from "@/components/app/section";
import { ThemeSection } from "@/components/app/theme-switch";
import { PageHeader } from "@/components/patterns/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { invoke } from "@/lib/functions";
import { requireAdmin } from "@/lib/tenant";
import type { KinescopeSettings, PlanPayment, PlanUsage } from "@/lib/types";
import { KinescopeKeysDialog } from "@/components/app/kinescope-keys";
import { KinescopeSettingsForm } from "@/components/app/kinescope-settings";
import { checkKinescope, createKinescopeWebhook, createPlanPayment, disconnectKinescope, listKinescopeProjects, revealKinescopeKey, saveImage, saveInitialPassword, saveKinescope, saveSchool, syncPlanPayments } from "./actions";

type LogoKind = "logo" | "logo-light" | "logo-short" | "logo-short-light";

const TABS = { profile: "tabProfile", design: "tabDesign", plan: "tabPlan", settings: "tabSettings" } as const;

export default async function SchoolProfilePage({ params, searchParams }: PageProps<"/[school]/admin">) {
  const { school: slug } = await params;
  const { school, supabase } = await requireAdmin(slug);
  const { data: secret } = await supabase.from("school_secrets").select("initial_password").eq("school_id", school.id).maybeSingle();
  const { data: usage } = await supabase.rpc("school_usage", { p_school: school.id }).maybeSingle<PlanUsage>();
  const { data: payments } = await supabase
    .from("plan_payments")
    .select("id, plan, term, amount, phone, status, created_at")
    .eq("school_id", school.id)
    .order("created_at", { ascending: false })
    .limit(5)
    .returns<PlanPayment[]>();
  const kinescope = await invoke<KinescopeSettings>(supabase, "kinescope", { action: "get", schoolId: school.id });
  // Пока тариф не загрузился, логотип не запираем: решает всё равно база.
  const logoLocked = usage?.has_pro === false;
  const t = await getTranslations("School");
  const tPassword = await getTranslations("InitialPassword");
  const tCommon = await getTranslations("Common");
  const tPage = await getTranslations("SchoolPage");
  const tKinescope = await getTranslations("Kinescope");
  // ?tab= — чтобы вернуться с другой страницы на ту же вкладку.
  const { tab } = await searchParams;
  const current = typeof tab === "string" && Object.hasOwn(TABS, tab) ? tab : "profile";
  return (
    <>
      <PageHeader
        title={t("title")}
        description={
          <CopyLink url={`${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/${slug}/courses`} label={t("copyStudentLink")} />
        }
      />
      {/* key: переход по ссылке с другим ?tab= должен переключить вкладку. */}
      <Tabs key={current} defaultValue={current} className="flex flex-col gap-150">
        <TabsList aria-label={t("tabsLabel")} className="max-w-full self-start bg-island [&_.indicator]:bg-primary">
          {Object.entries(TABS).map(([value, label]) => (
            <TabsTrigger key={value} value={value} className="px-100 data-[state=active]:text-on-primary bp-200:px-150">
              {/* На телефоне слово «школы» прячем, иначе четвёртая вкладка уезжает за край. */}
              {label === "tabProfile" ? (
                <span>
                  {t.rich(label, {
                    short: (chunks) => chunks,
                    rest: (chunks) => <span className="sr-only bp-200:not-sr-only">{chunks}</span>,
                  })}
                </span>
              ) : (
                t(label)
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="profile">
          <Section title={tPage("profile")}>
            <ActionForm action={saveSchool.bind(null, slug)}>
              <TextField label={tPage("name")} name="name" defaultValue={school.name} maxLength={120} required />
              <AreaField label={tPage("description")} optional name="description" defaultValue={school.description} rows={4} />
              <SubmitButton>{tCommon("save")}</SubmitButton>
            </ActionForm>
          </Section>
        </TabsContent>
        <TabsContent value="design" className="flex flex-col gap-150">
          {logoLocked ? (
            <Section title={tPage("logo")}>
              <EmptyState
                size="s"
                title={tPage("logoPro")}
                description={tPage("logoProText")}
                icon={<Lock />}
                action={
                  <Link href={`/${slug}/admin?tab=plan`} className="text-label-m underline">
                    {tCommon("seePlans")}
                  </Link>
                }
              />
            </Section>
          ) : (
            <Section
              title={tPage("logo")}
              description={tPage("logoHint")}
            >
              <div className="grid max-w-overlay-400 gap-200 bp-200:grid-cols-2">
                {[
                  { kind: "logo", title: tPage("logoDark"), url: school.logo_url, backdrop: "dark" },
                  { kind: "logo-light", title: tPage("logoLight"), url: school.logo_light_url, backdrop: "light" },
                  { kind: "logo-short", title: tPage("shortDark"), url: school.logo_short_url, backdrop: "dark" },
                  { kind: "logo-short-light", title: tPage("shortLight"), url: school.logo_short_light_url, backdrop: "light" },
                ].map(({ kind, title, url, backdrop }) => (
                  <div key={kind} className="flex min-w-0 flex-col gap-100">
                    <h3 className="text-label-m">{title}</h3>
                    <ImageField
                      url={url}
                      folder={`${school.id}/${kind}`}
                      label={tPage("upload")}
                      removeLabel={tCommon("delete")}
                      confirmTitle={tPage("deleteLogo", { title })}
                      save={saveImage.bind(null, slug, { kind: kind as LogoKind })}
                      fit="contain"
                      backdrop={backdrop as "dark" | "light"}
                      tile
                    />
                  </div>
                ))}
              </div>
            </Section>
          )}
          <Section title={tPage("promo")} description={tPage("promoHint")}>
            <ImageField
              url={school.promo_image_url}
              folder={`${school.id}/promo`}
              label={tPage("uploadBanner")}
              removeLabel={tPage("deleteBanner")}
              save={saveImage.bind(null, slug, { kind: "school" })}
            />
          </Section>
        </TabsContent>
        <TabsContent value="plan" className="flex flex-col gap-150">
          <PlanTab
            usage={usage}
            school={slug}
            payments={payments ?? []}
            pay={{ lite: createPlanPayment.bind(null, slug, "lite"), pro: createPlanPayment.bind(null, slug, "pro") }}
            sync={syncPlanPayments.bind(null, slug)}
          />
        </TabsContent>
        <TabsContent value="settings" className="flex flex-col gap-150">
          <ThemeSection />
          <LanguageSection />
          <McpConnect schoolId={school.id} />
          <Section
            collapsible
            title={tPassword("title")}
            description={tPassword("description")}
          >
            <ActionForm action={saveInitialPassword.bind(null, slug)}>
              <TextField
                label={tPassword("label")}
                hint={tPassword("hint")}
                name="password"
                type="text"
                defaultValue={secret?.initial_password ?? ""}
                autoComplete="off"
                minLength={8}
                maxLength={72}
                required
              />
              <SubmitButton>{tCommon("save")}</SubmitButton>
            </ActionForm>
          </Section>
          <Section
            collapsible
            title={tKinescope("title")}
            description={tKinescope("description")}
            action={
              "error" in kinescope ? null : (
                <KinescopeKeysDialog save={saveKinescope.bind(null, slug)} reveal={revealKinescopeKey.bind(null, slug)} uploadHint={kinescope.uploadTokenHint} manageHint={kinescope.manageTokenHint} />
              )
            }
          >
            <KinescopeSettingsForm
              settings={kinescope}
              save={saveKinescope.bind(null, slug)}
              check={checkKinescope.bind(null, slug)}
              disconnect={disconnectKinescope.bind(null, slug)}
              createWebhook={createKinescopeWebhook.bind(null, slug)}
              listProjects={listKinescopeProjects.bind(null, slug)}
            />
          </Section>
          <Link
            href={`/${slug}/set-password`}
            className="flex items-center gap-150 rounded-400 bg-island p-200 transition duration-200 ease-100 hover:bg-sunken bp-200:p-300"
          >
            <KeyRound aria-hidden="true" className="size-250 shrink-0" />
            <span className="min-w-0 flex-1 text-title-m">{tCommon("changePassword")}</span>
            <ChevronRight aria-hidden="true" className="size-250 shrink-0 text-text-muted" />
          </Link>
        </TabsContent>
      </Tabs>
    </>
  );
}
