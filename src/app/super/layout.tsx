import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Super");
  return { title: t("platform"), robots: { index: false, follow: false } };
}

export default function SuperLayout({ children }: LayoutProps<"/super">) {
  return children;
}
