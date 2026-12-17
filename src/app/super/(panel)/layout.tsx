import { cookies } from "next/headers";
import { superSignOut } from "@/app/super/actions";
import { SuperNav } from "@/components/app/super-nav";
import { AppShell } from "@/components/patterns/app-shell";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";
import { requireSuper } from "@/lib/super";

export default async function SuperPanelLayout({ children }: LayoutProps<"/super">) {
  const { user } = await requireSuper();
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "1";
  return (
    <AppShell defaultCollapsed={collapsed} sidebar={<SuperNav email={user?.email ?? ""} signOut={superSignOut} />}>
      {children}
    </AppShell>
  );
}
