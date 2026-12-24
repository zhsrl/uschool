"use client";

import { useTranslations } from "next-intl";
import { CirclePause, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { addStaff, removeStaff, resetStaffPassword, saveStaff, setStaffActive } from "@/app/[school]/admin/actions";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { ActionSwitch, ConfirmButton, PasswordNotice, ResetPasswordButton } from "@/components/app/admin-controls";
import { DialogScroll } from "@/components/app/dialog-scroll";
import { Section } from "@/components/app/section";
import { StudentAvatar } from "@/components/app/student-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { PERMISSIONS, staffRole, type StaffRole } from "@/lib/permissions";
import type { Permission } from "@/lib/types";

export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "staff";
  permissions: Permission[];
  active: boolean;
};

const ROLES: StaffRole[] = ["admin", "methodist", "curator", "accessManager", "custom"];

/** Роль и, для своей роли, разделы. Уходит в действие полями role и permission. */
function RoleFields({ initial, permissions = [] }: { initial: StaffRole; permissions?: Permission[] }) {
  const t = useTranslations("TeamPage");
  const [role, setRole] = useState<StaffRole>(initial);
  return (
    <>
      <RadioGroup name="role" label={t("role")} value={role} onValueChange={(value) => setRole(value as StaffRole)}>
        {ROLES.map((item) => (
          <Radio key={item} value={item} label={t(`roles.${item}`)} description={t(`roleHints.${item}`)} />
        ))}
      </RadioGroup>
      {role === "custom" ? (
        <fieldset className="flex flex-col gap-100">
          <legend className="mb-100 text-label-m">{t("sections")}</legend>
          {PERMISSIONS.map((item) => (
            <Checkbox key={item} name="permission" value={item} label={t(`permissions.${item}`)} defaultChecked={permissions.includes(item)} />
          ))}
        </fieldset>
      ) : null}
    </>
  );
}

function AddStaffDialog({ slug }: { slug: string }) {
  const t = useTranslations("TeamPage");
  const tCommon = useTranslations("Common");
  const tAuth = useTranslations("Auth");
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState<string>();

  function change(next: boolean) {
    setOpen(next);
    if (!next) setPassword(undefined);
  }

  // Пока пароль на экране, случайный клик мимо или Esc не должны его потерять.
  const keep = (event: Event) => {
    if (password) event.preventDefault();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button iconStart={<Plus />}>{t("add")}</Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} onInteractOutside={keep} onEscapeKeyDown={keep}>
        <DialogHeader>
          <DialogTitle>{password ? t("added") : t("new")}</DialogTitle>
        </DialogHeader>
        {password ? (
          <>
            <PasswordNotice password={password} title={t("givePassword")} />
            <DialogFooter>
              <DialogClose asChild>
                <Button>{t("done")}</Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          <DialogScroll>
            <ActionForm
              action={async (form) => {
                const result = await addStaff(slug, form);
                if (result?.password) setPassword(result.password);
                else if (!result?.error) change(false);
                return result;
              }}
            >
              <FormField label={tAuth("email")}>
                <Input name="email" type="email" autoComplete="off" required />
              </FormField>
              <FormField label={t("name")} optional>
                <Input name="fullName" autoComplete="off" maxLength={120} />
              </FormField>
              <RoleFields initial="methodist" />
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="secondary">{tCommon("cancel")}</Button>
                </DialogClose>
                <SubmitButton className="grid">{tCommon("add")}</SubmitButton>
              </DialogFooter>
            </ActionForm>
          </DialogScroll>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditStaffDialog({ slug, member }: { slug: string; member: TeamMember }) {
  const t = useTranslations("TeamPage");
  const tCommon = useTranslations("Common");
  const [open, setOpen] = useState(false);
  const title = member.name || member.email;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <IconButton label={t("edit", { name: title })} icon={<Pencil />} tooltip={false} />
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogScroll>
          <div className="flex flex-col gap-300">
            <ActionForm
              action={async (form) => {
                const result = await saveStaff(slug, member.id, form);
                if (!result?.error) setOpen(false);
                return result;
              }}
            >
              <FormField label={t("name")} optional>
                <Input name="fullName" defaultValue={member.name} autoComplete="off" maxLength={120} />
              </FormField>
              <RoleFields initial={staffRole(member)} permissions={member.permissions} />
              <SubmitButton>{tCommon("save")}</SubmitButton>
            </ActionForm>
            <ActionSwitch label={t("active")} description={t("activeHint")} checked={member.active} action={setStaffActive.bind(null, slug, member.id)} />
            <ResetPasswordButton action={resetStaffPassword.bind(null, slug, member.id)} label={t("resetPassword")} noticeTitle={t("givePassword")} />
            <div>
              <ConfirmButton
                label={t("remove")}
                title={t("removeTitle", { name: title })}
                description={t("removeText")}
                action={removeStaff.bind(null, slug, member.id)}
              />
            </div>
          </div>
        </DialogScroll>
      </DialogContent>
    </Dialog>
  );
}

/** Админы и сотрудники школы. Себя изменить нельзя: так в школе всегда остаётся админ. */
export function Team({ slug, selfId, members }: { slug: string; selfId: string; members: TeamMember[] }) {
  const t = useTranslations("TeamPage");
  return (
    <Section title={t("total", { count: members.length })} action={<AddStaffDialog slug={slug} />}>
      <ul className="flex flex-col gap-100">
        {members.map((member) => {
          const role = staffRole(member);
          return (
            <li key={member.id} className="flex items-center gap-150 rounded-300 bg-canvas p-150">
              <StudentAvatar name={member.name || member.email} />
              <div className="flex min-w-0 flex-1 flex-col gap-100 bp-200:flex-row bp-200:items-center bp-200:justify-between">
                <span className="min-w-0">
                  <span className="block truncate">{member.name || member.email}</span>
                  {member.name ? <span className="block truncate text-body-s text-text-muted">{member.email}</span> : null}
                  {role === "custom" ? (
                    <span className="block text-body-s text-text-muted">
                      {member.permissions.map((item) => t(`permissions.${item}`)).join(", ")}
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-wrap items-center gap-100">
                  {member.active ? null : (
                    <Badge tone="warning" icon={<CirclePause />}>
                      {t("off")}
                    </Badge>
                  )}
                  <Badge tone={role === "admin" ? "success" : "neutral"}>{t(`roles.${role}`)}</Badge>
                  {member.id === selfId ? <Badge tone="neutral">{t("you")}</Badge> : null}
                </span>
              </div>
              {member.id === selfId ? null : <EditStaffDialog slug={slug} member={member} />}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
