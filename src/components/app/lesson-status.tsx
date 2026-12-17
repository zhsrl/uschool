"use client";

import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

/** Отмечает, что студент открыл урок, и даёт пометить его пройденным. */
export function LessonStatus({
  done,
  track,
}: {
  done: boolean;
  track: (progress?: { completed?: boolean }) => Promise<{ error?: string }>;
}) {
  const [completed, setCompleted] = useState(done);
  const [pending, start] = useTransition();
  const opened = useRef(false);
  const t = useTranslations("LessonList");

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    track().catch(() => {});
  }, [track]);

  function complete() {
    start(async () => {
      const result = await track({ completed: true });
      if (result.error) toast({ title: result.error, variant: "error" });
      else setCompleted(true);
    });
  }

  return (
    <div>
      {completed ? (
        <Badge tone="success">{t("done")}</Badge>
      ) : (
        <Button variant="secondary" iconStart={<Check />} loading={pending} onClick={complete}>
          {t("markDone")}
        </Button>
      )}
    </div>
  );
}
