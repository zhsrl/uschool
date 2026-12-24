"use client";

import { Ban, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { createApiKey, revokeApiKey } from "@/app/[school]/admin/actions";
import { ConfirmButton } from "@/components/app/admin-controls";
import { CopyCode } from "@/components/app/copy-code";
import { Section } from "@/components/app/section";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectItem } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import type { Locale } from "@/i18n/config";
import { formatDay, formatOpening } from "@/lib/schedule";

export type ApiKey = {
  id: string;
  name: string;
  source: "webhook" | "mcp";
  key_hint: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

type Named = { id: string; title: string };

/** Диалог создания ключа: после создания ключ показывается один раз, закрыть его случайным кликом нельзя. */
function CreateKey({ slug }: { slug: string }) {
  const t = useTranslations("AccessPage");
  const tCommon = useTranslations("Common");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [source, setSource] = useState("webhook");
  const [token, setToken] = useState<string>();
  const [pending, setPending] = useState(false);

  function change(next: boolean) {
    setOpen(next);
    if (!next) {
      setToken(undefined);
      setName("");
    }
  }
  const keep = (event: Event) => {
    if (token) event.preventDefault();
  };

  async function submit() {
    setPending(true);
    const form = new FormData();
    form.set("name", name);
    form.set("source", source);
    const result = await createApiKey(slug, form);
    setPending(false);
    if ("error" in result) toast({ title: result.error, variant: "error" });
    else setToken(result.token);
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button iconStart={<Plus />}>{t("createKey")}</Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} onInteractOutside={keep} onEscapeKeyDown={keep}>
        <DialogHeader>
          <DialogTitle>{token ? t("keyReady") : t("createKey")}</DialogTitle>
        </DialogHeader>
        {token ? (
          <>
            <Alert tone="warning" title={t("keyOnce")}>
              <CopyCode code={token} label={t("copyKey")} />
            </Alert>
            <DialogFooter>
              <DialogClose asChild>
                <Button>{t("keySaved")}</Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          <>
            <FormField label={t("keyName")} hint={t("keyNameHint")}>
              <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} autoComplete="off" />
            </FormField>
            <FormField label={t("keySource")} hint={t("keySourceHint")}>
              <Select value={source} onValueChange={setSource}>
                <SelectItem value="webhook">{t("source.webhook")}</SelectItem>
                <SelectItem value="mcp">{t("source.mcp")}</SelectItem>
              </Select>
            </FormField>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">{tCommon("cancel")}</Button>
              </DialogClose>
              <Button loading={pending} disabled={!name.trim()} onClick={submit}>
                {t("createKey")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Вкладка «Подключение»: ключи, адрес и пример запроса, идентификаторы курсов и потоков для бота. */
export function ApiKeys({
  slug,
  keys,
  endpoint,
  courses,
  streams,
}: {
  slug: string;
  keys: ApiKey[];
  endpoint: string;
  courses: Named[];
  streams: Named[];
}) {
  const t = useTranslations("AccessPage");
  const locale = useLocale() as Locale;
  const example = `curl -X POST '${endpoint}' \\
  -H 'Authorization: Bearer <${t("exampleKey")}>' \\
  -H 'Content-Type: application/json' \\
  -d '{"action":"grant","email":"student@example.com","order_id":"order-1001","course_id":"<${t("exampleCourse")}>","months":3}'`;

  return (
    <div className="flex flex-col gap-150">
      <Section title={t("keysTitle")} description={t("keysHint")} action={<CreateKey slug={slug} />}>
        {keys.length ? (
          <ul className="flex flex-col gap-100">
            {keys.map((key) => (
              <li key={key.id} className="flex flex-wrap items-center justify-between gap-150 rounded-300 bg-canvas p-150">
                <span className="flex min-w-0 flex-col gap-050">
                  <span className="truncate text-body-m">{key.name}</span>
                  <span className="text-body-s text-text-muted">
                    <code className="font-mono">usk_…{key.key_hint}</code> · {t(`source.${key.source}`)} · {t("created", { date: formatDay(key.created_at, locale) })} ·{" "}
                    {key.last_used_at ? t("lastUsed", { date: formatOpening(key.last_used_at, locale) }) : t("neverUsed")}
                  </span>
                </span>
                <span className="flex items-center gap-100">
                  {key.revoked_at ? (
                    <Badge tone="neutral" icon={<Ban />}>{t("keyRevokedBadge")}</Badge>
                  ) : (
                    <>
                      <Badge tone="success">{t("keyActive")}</Badge>
                      <ConfirmButton
                        label={t("revokeKey")}
                        title={t("revokeKeyTitle", { name: key.name })}
                        description={t("revokeKeyText")}
                        action={revokeApiKey.bind(null, slug, key.id)}
                      />
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-m text-text-muted">{t("noKeys")}</p>
        )}
      </Section>

      <Section title={t("howTitle")} description={t("howHint")}>
        <div className="flex flex-col gap-150">
          <div className="flex flex-wrap items-center gap-100">
            <span className="text-label-m">{t("endpoint")}</span>
            <CopyCode code={endpoint} label={t("copyEndpoint")} />
          </div>
          <pre className="overflow-x-auto rounded-300 bg-canvas p-150 font-mono text-code-s">{example}</pre>
          <dl className="flex flex-col gap-100 text-body-s">
            <div className="flex flex-col gap-050">
              <dt className="font-mono">action</dt>
              <dd className="text-text-muted">{t("fieldAction")}</dd>
            </div>
            <div className="flex flex-col gap-050">
              <dt className="font-mono">email</dt>
              <dd className="text-text-muted">{t("fieldEmail")}</dd>
            </div>
            <div className="flex flex-col gap-050">
              <dt className="font-mono">order_id</dt>
              <dd className="text-text-muted">{t("fieldOrder")}</dd>
            </div>
            <div className="flex flex-col gap-050">
              <dt className="font-mono">course_id / stream_id</dt>
              <dd className="text-text-muted">{t("fieldTarget")}</dd>
            </div>
            <div className="flex flex-col gap-050">
              <dt className="font-mono">months / days / expires_at</dt>
              <dd className="text-text-muted">{t("fieldTerm")}</dd>
            </div>
            <div className="flex flex-col gap-050">
              <dt className="font-mono">full_name, phone</dt>
              <dd className="text-text-muted">{t("fieldName")}</dd>
            </div>
          </dl>
          <p className="text-body-s text-text-muted">{t("responseHint")}</p>
        </div>
      </Section>

      <Section title={t("idsTitle")} description={t("idsHint")}>
        <div className="flex flex-col gap-100">
          {[...courses.map((item) => ({ ...item, kind: t("kindCourseShort") })), ...streams.map((item) => ({ ...item, kind: t("kindStream") }))].map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-100 rounded-300 bg-canvas p-150">
              <span className="min-w-0">
                <span className="block truncate text-body-m">{item.title}</span>
                <span className="block text-body-s text-text-muted">{item.kind}</span>
              </span>
              <CopyCode code={item.id} label={t("copyId")} />
            </div>
          ))}
          {courses.length + streams.length === 0 ? <p className="text-body-m text-text-muted">{t("noIds")}</p> : null}
        </div>
      </Section>
    </div>
  );
}
