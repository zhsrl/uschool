/** Срок доступа, как его выбирает админ: бессрочно, на несколько месяцев или до даты. */
export type AccessTerm = { kind: "forever" } | { kind: "months"; months: 1 | 3 | 12 } | { kind: "date"; date: string };

/** Что делать с доступом: на курс (личное назначение) или на поток. */
export type AccessTarget = { courseId: string } | { streamId: string };

/** Состояние одной строки доступа: действует, срок вышел, отозван. Считается так же, как в базе. */
export type AccessState = "active" | "expired" | "revoked";

export type AccessRow = { expires_at: string | null; revoked_at: string | null };

export function accessState(row: AccessRow, now = Date.now()): AccessState {
  if (row.revoked_at) return "revoked";
  if (row.expires_at && new Date(row.expires_at).getTime() <= now) return "expired";
  return "active";
}
