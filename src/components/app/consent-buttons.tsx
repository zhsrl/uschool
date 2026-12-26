"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { decide } from "@/app/oauth/consent/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function ConsentButtons({ authorizationId, canApprove }: { authorizationId: string; canApprove: boolean }) {
  const t = useTranslations("McpConsent");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const choose = (approve: boolean) =>
    start(async () => {
      setError((await decide(authorizationId, approve))?.error);
    });

  return (
    <div className="flex flex-col gap-100">
      {error ? <Alert tone="error" title={error} /> : null}
      {canApprove ? (
        <Button loading={pending} onClick={() => choose(true)}>
          {t("allow")}
        </Button>
      ) : null}
      <Button variant="secondary" disabled={pending} onClick={() => choose(false)}>
        {t("deny")}
      </Button>
    </div>
  );
}
