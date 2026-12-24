import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { AdminNav } from "@/components/app/admin-nav";
import { AppShell } from "@/components/patterns/app-shell";
import { signOut } from "@/lib/auth-actions";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";
import { requireStaff } from "@/lib/tenant";
import type { PlanUsage } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return { title: t("admin") };
}

export default async function AdminLayout({ children, params }: LayoutProps<"/[school]/admin">) {
  const { school: slug } = await params;
  const { school, supabase, membership } = await requireStaff(slug);
  // Тариф показываем только админу: страница тарифа сотруднику закрыта.
  const { data: usage } =
    membership.role === "admin" ? await supabase.rpc("school_usage", { p_school: school.id }).maybeSingle<PlanUsage>() : { data: null };
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "1";
  return (
    <AppShell
      defaultCollapsed={collapsed}
      sidebar={
        <AdminNav
          slug={slug}
          member={{ role: membership.role, permissions: membership.permissions }}
          schoolName={school.name}
          logoUrl={school.logo_url}
          shortLogoUrl={school.logo_short_url}
          lightLogoUrl={school.logo_light_url}
          shortLightLogoUrl={school.logo_short_light_url}
          signOut={signOut.bind(null, slug)}
          plan={usage ? { plan: usage.plan, state: usage.state } : null}
        />
      }
    >
      {children}
    </AppShell>
  );
}
