"use client";

import { Plug, Unplug } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { ConfirmButton } from "@/components/app/admin-controls";
import { CopyLink } from "@/components/app/copy-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import type { ActionResult, KinescopeSettings } from "@/lib/types";

/** Основной блок открыт, только когда сохранены оба API-ключа (они вводятся в диалоге «+ API ключ»). */
export function KinescopeSettingsForm({
  settings,
  save,
  check,
  disconnect,
  createWebhook,
  listProjects,
}: {
  settings: KinescopeSettings | { error: string };
  save: (form: FormData) => Promise<ActionResult>;
  check: () => Promise<ActionResult>;
  disconnect: () => Promise<ActionResult>;
  createWebhook: () => Promise<ActionResult>;
  listProjects: () => Promise<
    { error: string } | { projects: { id: string; name: string }[] }
  >;
}) {
  const t = useTranslations("Kinescope");
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<string>();
  const [projectId, setProjectId] = useState(
    "error" in settings ? "" : (settings.projectId ?? ""),
  );
  const [projects, setProjects] = useState<{ id: string; name: string }[]>();

  if ("error" in settings) return <Alert tone="error" title={settings.error} />;
  const connected = Boolean(
    settings.projectId && settings.uploadTokenHint && settings.manageTokenHint,
  );
  const keys = Boolean(settings.uploadTokenHint && settings.manageTokenHint);

  return (
    <div className="flex flex-col gap-200">
      {!settings.encryptionReady ? (
        <Alert tone="error" title={t("noEncryption")} />
      ) : null}
      {!keys ? <Alert tone="neutral" title={t("keysRequired")} /> : null}
      <ActionForm action={save}>
        <fieldset
          disabled={!keys}
          className="m-0 flex min-w-0 flex-col gap-200 border-0 p-0 disabled:opacity-40"
        >
          <div className="flex flex-col gap-100">
            <label
              htmlFor="kinescope-project-id"
              className="text-label-m text-text"
            >
              {t("projectId")}
            </label>
            <div className="flex flex-col gap-100 bp-200:flex-row bp-200:items-center">
              <div className="min-w-0 flex-1">
                <Input
                  id="kinescope-project-id"
                  name="projectId"
                  value={projectId}
                  onChange={(event) => setProjectId(event.target.value)}
                  autoComplete="off"
                  maxLength={64}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                loading={pending}
                disabled={!settings.manageTokenHint}
                onClick={() =>
                  start(async () => {
                    setProblem(undefined);
                    const result = await listProjects();
                    if ("error" in result) return setProblem(result.error);
                    if (!result.projects.length)
                      return setProblem(t("projectsNone"));
                    // Единственный проект подставляем сразу, из нескольких даём выбрать.
                    if (result.projects.length === 1) {
                      setProjectId(result.projects[0].id);
                      setProjects(undefined);
                      return;
                    }
                    setProjects(result.projects);
                  })
                }
              >
                {t("getProjects")}
              </Button>
            </div>
            <p className="text-caption text-text-muted">{t("projectIdHint")}</p>
            {projects ? (
              <div
                role="group"
                aria-label={t("projectsPick")}
                className="flex flex-wrap gap-100"
              >
                {projects.map((project) => (
                  <Button
                    key={project.id}
                    type="button"
                    size="s"
                    variant={project.id === projectId ? "primary" : "secondary"}
                    aria-pressed={project.id === projectId}
                    onClick={() => setProjectId(project.id)}
                  >
                    {project.name}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
          {settings.webhookUrl ? (
            <div className="flex flex-col gap-050">
              <span className="text-label-m">{t("webhook")}</span>
              <CopyLink url={settings.webhookUrl} label={t("copyWebhook")} />
              <span className="text-body-s text-text-muted">
                {t("webhookHint")}
              </span>
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  loading={pending}
                  disabled={!settings.manageTokenHint}
                  onClick={() =>
                    start(async () => {
                      setProblem(undefined);
                      const result = await createWebhook();
                      if (result?.error) setProblem(result.error);
                      else
                        toast({
                          title: result?.message ?? t("webhookCreated"),
                          variant: "success",
                        });
                    })
                  }
                >
                  {t("webhookCreate")}
                </Button>
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-100">
            <SubmitButton>{t("save")}</SubmitButton>
            <Button
              type="button"
              variant="secondary"
              iconStart={<Plug />}
              loading={pending}
              disabled={!connected}
              onClick={() =>
                start(async () => {
                  setProblem(undefined);
                  const result = await check();
                  if (result?.error) setProblem(result.error);
                  else
                    toast({
                      title: result?.message ?? t("works"),
                      variant: "success",
                    });
                })
              }
            >
              {t("check")}
            </Button>
            {connected ||
            settings.uploadTokenHint ||
            settings.manageTokenHint ? (
              <ConfirmButton
                label={t("disconnect")}
                title={t("disconnectTitle")}
                description={t("disconnectText")}
                action={disconnect}
                variant="secondary"
                icon={<Unplug />}
              />
            ) : null}
          </div>
        </fieldset>
      </ActionForm>
      {problem ? <Alert tone="error" title={problem} /> : null}
    </div>
  );
}
