import { User } from "lucide-react";

/** Круглый аватар студента: первая буква имени, а без имени — иконка пользователя. */
export function StudentAvatar({ name }: { name: string }) {
  const letter = name.trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-500 shrink-0 items-center justify-center rounded-full bg-sunken text-label-m text-text-muted"
    >
      {letter || <User className="size-250" />}
    </span>
  );
}
