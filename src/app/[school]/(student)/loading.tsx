import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  const t = useTranslations("Common");
  return (
    <Card className="flex flex-col gap-150 p-300" aria-busy="true" aria-label={t("loading")}>
      <Skeleton className="h-600 w-full" />
      <Skeleton className="h-300 w-full" />
      <Skeleton className="h-300 w-full" />
    </Card>
  );
}
