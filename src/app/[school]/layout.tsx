import type { Metadata } from "next";
import { getSchool } from "@/lib/tenant";

/** Значок вкладки — короткий логотип школы. Пока его нет, остаётся общий app/icon.svg. */
export async function generateMetadata({ params }: LayoutProps<"/[school]">): Promise<Metadata> {
  const { school: slug } = await params;
  const { logo_short_url } = await getSchool(slug);
  return logo_short_url ? { icons: { icon: logo_short_url } } : {};
}

export default function SchoolLayout({ children }: LayoutProps<"/[school]">) {
  return children;
}
