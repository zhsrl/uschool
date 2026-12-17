import { DATE_LOCALES, formatDay } from "@/lib/schedule";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { resetAdminPassword, setBlocked } from "@/app/super/actions";
import { ConfirmButton } from "@/components/app/admin-controls";
import { LinkButton } from "@/components/app/fields";
import { SchoolLogo } from "@/components/app/logo";
import { Section } from "@/components/app/section";
import { AdminPasswordButton } from "@/components/app/super-controls";
import { PLAN_NAMES, planText, schoolStatus } from "@/components/app/super-plan";
import { PlanDialog } from "@/components/app/super-plan-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getPlatformSchools, getSchoolLogos, requireSuper } from "@/lib/super";
import type { PlanPayment } from "@/lib/types";

const TABS = ["about", "plan", "payments", "settings"] as const;

/** Картинки школы на вкладке «О школе»: логотипы и баннер. Фон логотипа соответствует теме, для которой он сделан. */
function SchoolImage({ title, url, className }: { title: string; url: string | null | undefined; className: string }) {
  if (!url) return null;
  return (
    <figure className="flex min-w-0 flex-col gap-100">
      <figcaption className="text-label-s text-text-muted">{title}</figcaption>
      <picture className="block rounded-300 bg-canvas p-150">
        <img src={url} alt={title} className={className} />
      </picture>
    </figure>
  );
}

export default async function SuperSchoolPage({ params }: PageProps<"/super/schools/[id]">) {
  const { id } = await params;
  const { supabase } = await requireSuper();
  const { schools, blocked } = await getPlatformSchools();
  const school = schools.find((item) => item.id === id);
  if (!school) notFound();
  const t = await getTranslations("Super");
  const locale = await getLocale();
  const { data, error } = await supabase.rpc("platform_payments", { p_school: school.id });
  if (error) throw new Error(error.message);
  const payments = (data as PlanPayment[]).filter((payment) => payment.status === "completed");
  const about = (await getSchoolLogos([school.slug])).get(school.slug);
  const address = `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/${school.slug}/login`;
  const isBlocked = blocked.has(school.id);
  const status = schoolStatus(school, isBlocked, t);

  return (
    <>
      <PageHeader
        title={school.name}
        description={`/${school.slug}`}
        actions={
          <>
            <Badge tone={status.tone}>{status.label}</Badge>
            <LinkButton href="/super" variant="ghost" direction="back">
              {t("allSchools")}
            </LinkButton>
          </>
        }
      />

      <Tabs defaultValue="about" className="flex flex-col gap-150">
        <TabsList aria-label={t("sections")} className="max-w-full self-start bg-island [&_.indicator]:bg-primary">
          {TABS.map((value) => (
            <TabsTrigger key={value} value={value} className="px-100 data-[state=active]:text-on-primary bp-200:px-150">
              {/* На телефоне «оплаты» прячем, иначе четвёртая вкладка уезжает за край. */}
              {value === "payments" ? (
                <span>
                  {t.rich("paymentsShort", { rest: (chunks) => <span className="sr-only bp-200:not-sr-only">{chunks}</span> })}
                </span>
              ) : (
                t(value)
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="about">
          <Section title={t("about")}>
            <SchoolLogo school={{ name: school.name, logo_url: about?.logo_url, logo_light_url: about?.logo_light_url }} />
            <dl className="flex flex-col gap-150">
              {[
                [t("name"), school.name],
                [t("description"), about?.description || t("empty")],
                [t("loginAddress"), address],
                [t("created"), formatDay(school.created_at, locale)],
                [t("plan"), planText(school, t, locale)],
                [t("students"), school.students],
                [t("courses"), school.courses],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col gap-050">
                  <dt className="text-label-s text-text-muted">{label}</dt>
                  <dd className="text-body-m wrap-break-word whitespace-pre-line">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="grid gap-150 bp-200:grid-cols-2">
              <SchoolImage title={t("darkLogo")} url={about?.logo_url} className="h-500 max-w-full object-contain" />
              <SchoolImage title={t("shortLogo")} url={about?.logo_short_url} className="size-500 object-contain" />
            </div>
            <SchoolImage title={t("promo")} url={about?.promo_image_url} className="w-full rounded-200 object-cover" />
          </Section>
        </TabsContent>

        <TabsContent value="plan">
          <Section title={t("plan")} description={planText(school, t, locale)}>
            <div>
              <PlanDialog key={school.plan} slug={school.slug} plan={school.plan} />
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="payments">
          <Section title={t("paidInvoices")}>
            {payments.length ? (
            <Table label={t("invoices")}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("date")}</TableHead>
                  <TableHead>{t("plan")}</TableHead>
                  <TableHead numeric>{t("amount")}</TableHead>
                  <TableHead>{t("phone")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell mono>{formatDay(payment.created_at, locale)}</TableCell>
                    <TableCell>
                      {PLAN_NAMES[payment.plan]}, {payment.term === "year" ? t("year") : t("month")}
                    </TableCell>
                    <TableCell numeric>{payment.amount.toLocaleString(DATE_LOCALES[locale])}</TableCell>
                    <TableCell mono>{payment.phone}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            ) : (
              <p className="text-body-m text-text-muted">{t("noInvoices")}</p>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="settings" className="flex flex-col gap-150">
          <Section title={t("admins")}>
            {school.admins.length ? (
              school.admins.map((admin) => (
                <div key={admin.id} className="flex flex-col gap-100 rounded-300 bg-canvas p-200">
                  <div>
                    <span className="block text-label-m break-all">{admin.email}</span>
                    <span className="block text-body-s text-text-muted">
                      {admin.name || t("noName")}
                      {admin.active ? "" : ` · ${t("disabled")}`}
                    </span>
                  </div>
                  <AdminPasswordButton action={resetAdminPassword.bind(null, school.id, admin.id)} />
                </div>
              ))
            ) : (
              <p className="text-body-m text-text-muted">{t("noAdmins")}</p>
            )}
          </Section>

          <Section
            title={t("access")}
            description={
              isBlocked
                ? t("blockedText")
                : t("blockHint")
            }
          >
            <div>
              <ConfirmButton
                variant="secondary"
                icon={null}
                label={isBlocked ? t("unblock") : t("block")}
                title={t(isBlocked ? "unblockTitle" : "blockTitle", { name: school.name })}
                description={isBlocked ? t("unblockText") : t("blockText")}
                action={setBlocked.bind(null, school.id, !isBlocked)}
              />
            </div>
          </Section>
        </TabsContent>
      </Tabs>
    </>
  );
}
