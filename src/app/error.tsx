"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("Errors");
  return (
    <main className="mx-auto w-full max-w-overlay-400 p-200">
      <Card>
        <EmptyState
          tone="error"
          title={t("loadTitle")}
          description={t("loadDescription")}
          action={<Button onClick={reset}>{t("retry")}</Button>}
        />
      </Card>
    </main>
  );
}
