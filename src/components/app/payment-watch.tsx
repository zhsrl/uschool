"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

/** Пока счёт не оплачен, спрашиваем Kaspi: вебхук мог не дойти. Через пять минут — только по кнопке. */
export function PaymentWatch({ sync }: { sync: () => Promise<void> }) {
  const t = useTranslations("Plan");
  const [pending, start] = useTransition();
  const [checks, setChecks] = useState(0);
  // После проверки страница обновляется и sync приходит новой ссылкой: держим в ref, чтобы таймер не перезапускался.
  const latest = useRef(sync);
  useEffect(() => {
    latest.current = sync;
  }, [sync]);
  useEffect(() => {
    if (checks >= 60) return;
    const timer = setTimeout(
      async () => {
        await latest.current();
        setChecks((value) => value + 1);
      },
      checks === 0 ? 0 : 5000,
    );
    return () => clearTimeout(timer);
  }, [checks]);
  return (
    <div>
      <Button variant="secondary" loading={pending} onClick={() => start(sync)}>
        {t("checkPayment")}
      </Button>
    </div>
  );
}
