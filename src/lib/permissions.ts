// Права сотрудников. Защита — в базе (private.has_permission и политики), здесь только то, что показывать.
import type { Membership, Permission } from "@/lib/types";

export const PERMISSIONS: readonly Permission[] = ["content", "students", "access"];

/** «admin» — только администратору: команда, настройки школы, тариф, ключи. */
export type Need = Permission | "admin";

/** Готовые роли — это наборы прав; любой другой набор считается своей ролью. */
export const ROLE_PRESETS = {
  methodist: ["content"],
  curator: ["students"],
  accessManager: ["access"],
} satisfies Record<string, Permission[]>;

export type StaffRole = "admin" | keyof typeof ROLE_PRESETS | "custom";

type Who = Pick<Membership, "role" | "permissions">;

/** Админу можно всё, сотруднику — хотя бы одно из перечисленного. */
export function can(member: Who, ...need: Need[]) {
  if (member.role === "admin") return true;
  return member.role === "staff" && need.some((item) => item !== "admin" && member.permissions?.includes(item));
}

/** Куда ведёт «админка»: первый доступный раздел. Студенту — в кабинет. */
export function adminHome(slug: string, member: Who) {
  if (member.role === "admin") return `/${slug}/admin`;
  if (can(member, "content")) return `/${slug}/admin/courses`;
  if (can(member, "students")) return `/${slug}/admin/students`;
  if (can(member, "access")) return `/${slug}/admin/access`;
  return `/${slug}/courses`;
}

export function staffRole(member: Who): StaffRole {
  if (member.role === "admin") return "admin";
  const own = PERMISSIONS.filter((item) => member.permissions?.includes(item)).join();
  const preset = Object.entries(ROLE_PRESETS).find(([, list]) => list.join() === own);
  return preset ? (preset[0] as keyof typeof ROLE_PRESETS) : "custom";
}
