import { useTranslations } from "next-intl";
import { LinkButton } from "@/components/app/fields";
import { SearchX } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  const t = useTranslations("Errors");
  return (
    <main className="mx-auto w-full max-w-overlay-400 p-200">
      <Card>
        <EmptyState
          title={t("notFoundTitle")}
          description={t("notFoundDescription")}
          icon={<SearchX />}
          action={
            <LinkButton href="/" variant="secondary">{t("home")}</LinkButton>
          }
        />
      </Card>
    </main>
  );
}
