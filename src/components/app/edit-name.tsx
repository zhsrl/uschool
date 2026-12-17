"use client";

import { useTranslations } from "next-intl";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { saveMyName } from "@/app/[school]/(student)/profile/actions";
import { EditDialog } from "@/components/app/edit-dialog";
import { TextField } from "@/components/app/fields";
import { Button } from "@/components/ui/button";

export function EditName({ slug, name }: { slug: string; name: string }) {
  const [open, setOpen] = useState(false);
  const t = useTranslations("LessonList");
  const tCommon = useTranslations("Common");
  return (
    <>
      <Button variant="secondary" size="s" iconStart={<Pencil />} onClick={() => setOpen(true)}>
        {tCommon("edit")}
      </Button>
      <EditDialog open={open} onClose={() => setOpen(false)} title={t("editName")} save={saveMyName.bind(null, slug)}>
        <TextField label={t("fullName")} name="name" defaultValue={name} maxLength={120} autoComplete="name" required />
      </EditDialog>
    </>
  );
}
