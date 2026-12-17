import type { requireAdmin } from "@/lib/tenant";

type Supabase = Awaited<ReturnType<typeof requireAdmin>>["supabase"];

/**
 * Номер упражнения «урок.упражнение»: уроки считаются по порядку во всём курсе (модули подряд).
 * Без exerciseId — номер, который получит новое упражнение.
 */
export async function exerciseNumber(supabase: Supabase, lesson: { id: string; module_id: string }, exerciseId?: string) {
  const { data: own } = await supabase.from("modules").select("course_id").eq("id", lesson.module_id).single();
  const modules = (await supabase.from("modules").select("id").eq("course_id", own?.course_id).order("sort_order")).data ?? [];
  const [{ data: lessons }, { data: exercises }] = await Promise.all([
    supabase.from("lessons").select("id, module_id").in("module_id", modules.map((m) => m.id)).order("sort_order"),
    supabase.from("exercises").select("id").eq("lesson_id", lesson.id).order("sort_order"),
  ]);
  const ordered = modules.flatMap((m) => (lessons ?? []).filter((l) => l.module_id === m.id));
  const list = exercises ?? [];
  const position = exerciseId ? list.findIndex((e) => e.id === exerciseId) : list.length;
  return `${ordered.findIndex((l) => l.id === lesson.id) + 1}.${position + 1}`;
}
