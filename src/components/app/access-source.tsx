"use client";

import { useLocale, useTranslations } from "next-intl";
import { Ban, CalendarPlus, Ellipsis, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { extendAccess, revokeAccess } from "@/app/[school]/admin/actions";
import { AccessTermPicker } from "@/components/app/access-term";
import { ConfirmDialog } from "@/components/app/admin-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { toast } from "@/components/ui/toast";
import { accessState, type AccessRow, type AccessTarget, type AccessTerm } from "@/lib/access";
import type { Locale } from "@/i18n/config";
import { formatDay } from "@/lib/schedule";
import type { ActionResult } from "@/lib/types";

/** Человеческая подпись состояния доступа: «Бессрочно», «До 12 марта 2027 г.», «Истёк …», «Отозван». */
export function useAccessLabel() {
  const t = useTranslations("AccessTerm");
  const locale = useLocale() as Locale;
  return (row: AccessRow) => {
    const state = accessState(row);
    if (state === "revoked") return { state, text: t("revoked"), tone: "neutral" as const };
    if (!row.expires_at) return { state, text: t("foreverShort"), tone: "success" as const };
    const day = formatDay(row.expires_at, locale);
    return state === "expired"
      ? { state, text: t("expiredOn", { date: day }), tone: "warning" as const }
      : { state, text: t("until", { date: day }), tone: "success" as const };
  };
}

/** Удаление студента из того, что даёт доступ (сейчас — из потока). */
type Removal = { name: string; remove: () => Promise<ActionResult> };

/**
 * «Продлить» (или «Вернуть») и «Отозвать» с диалогом выбора срока: кнопками в строке таблицы,
 * с menu — в меню «три точки». С removal меню есть всегда и в нём же удаление.
 */
export function AccessActions({
  slug,
  userId,
  target,
  row,
  removal,
  manage = true,
  menu = false,
}: {
  slug: string;
  userId: string;
  target: AccessTarget;
  row: AccessRow;
  removal?: Removal;
  /** Можно менять срок и отзывать (раздел «Доступ»). Удаление из потока от этого не зависит. */
  manage?: boolean;
  menu?: boolean;
}) {
  const t = useTranslations("AccessTerm");
  const tCommon = useTranslations("Common");
  const state = accessState(row);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState<AccessTerm>({ kind: "months", months: 1 });
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const tCohort = useTranslations("Cohort");
  const revoke = () => start(async () => report(await revokeAccess(slug, userId, target)));

  function report(result: Awaited<ReturnType<typeof extendAccess>>) {
    if (result?.error) toast({ title: result.error, variant: "error" });
    else {
      toast({ title: result?.message ?? tCommon("saved"), variant: "success" });
      setOpen(false);
    }
  }

  if (!manage && !removal) return null;

  return (
    <div className="flex items-center gap-050">
      {menu || removal ? (
        <>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <IconButton size="s" label={tCommon("actions")} icon={<Ellipsis />} loading={pending} tooltip={false} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {manage ? (
                <>
                  <DropdownMenuItem onSelect={() => setOpen(true)}>
                    <CalendarPlus />
                    {state === "revoked" ? t("restore") : t("extend")}
                  </DropdownMenuItem>
                  {state === "revoked" ? null : (
                    <DropdownMenuItem onSelect={revoke}>
                      <Ban />
                      {t("revoke")}
                    </DropdownMenuItem>
                  )}
                </>
              ) : null}
              {removal ? (
                <>
                  {manage ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuItem variant="danger" onSelect={() => setConfirm(true)}>
                    <Trash2 />
                    {tCohort("removeFrom")}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
          {removal ? (
            <ConfirmDialog
              open={confirm}
              onOpenChange={setConfirm}
              label={tCohort("removeFrom")}
              title={tCohort("removeTitle", { name: removal.name })}
              description={tCohort("removeText")}
              action={removal.remove}
            />
          ) : null}
        </>
      ) : (
        <>
          <Button variant="secondary" size="s" onClick={() => setOpen(true)}>
            {state === "revoked" ? t("restore") : t("extend")}
          </Button>
          {state === "revoked" ? null : (
            <Button variant="ghost" size="s" loading={pending} onClick={revoke}>
              {t("revoke")}
            </Button>
          )}
        </>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{state === "revoked" ? t("restoreTitle") : t("extendTitle")}</DialogTitle>
          </DialogHeader>
          <AccessTermPicker value={term} onChange={setTerm} hint={state === "active" ? t("extendHint") : undefined} />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{tCommon("cancel")}</Button>
            </DialogClose>
            <Button loading={pending} onClick={() => start(async () => report(await extendAccess(slug, userId, target, term)))}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Строка одного источника доступа (личное назначение или поток): срок и действия. */
export function AccessSource({
  slug,
  userId,
  target,
  title,
  row,
  removal,
  manage,
}: {
  slug: string;
  userId: string;
  target: AccessTarget;
  title: string;
  row: AccessRow;
  removal?: Removal;
  manage?: boolean;
}) {
  const label = useAccessLabel()(row);
  return (
    <div className="flex flex-wrap items-center justify-between gap-100">
      <div className="flex min-w-0 flex-col gap-050">
        <span className="truncate text-body-s text-text-muted">{title}</span>
        <Badge tone={label.tone}>{label.text}</Badge>
      </div>
      <AccessActions slug={slug} userId={userId} target={target} row={row} removal={removal} manage={manage} menu />
    </div>
  );
}
