"use client";

import Link from "next/link";
import { Breadcrumb, type BreadcrumbItem } from "@/components/ui/breadcrumb";

// Функцию linkComponent нельзя передать из серверного компонента — подставляем здесь.
export function Crumbs({ items }: { items: BreadcrumbItem[] }) {
  return <Breadcrumb linkComponent={Link} items={items} />;
}
