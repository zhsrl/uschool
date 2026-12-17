"use client";

// Клиентский по той же причине, что и fields.tsx: FormField читает props дочернего элемента.
import { useTranslations } from "next-intl";
import { FormField } from "@/components/ui/form-field";
import { Select, SelectItem } from "@/components/ui/select";
import { LANGUAGES, type Language } from "@/lib/languages";

export function LanguageField({ defaultValue = "ru" }: { defaultValue?: Language }) {
  const t = useTranslations("CourseLanguages");
  const tCourse = useTranslations("AdminCourse");
  return (
    <FormField label={tCourse("language")}>
      <Select name="language" defaultValue={defaultValue}>
        {LANGUAGES.map((code) => (
          <SelectItem key={code} value={code}>
            {t(code)}
          </SelectItem>
        ))}
      </Select>
    </FormField>
  );
}
