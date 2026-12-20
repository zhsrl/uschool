-- Срок доступа и источник выдачи (этап 1: только схема).
--
-- Доступ к курсу по-прежнему складывается из двух таблиц: course_enrollments (личное назначение) и
-- stream_members + stream_courses (поток). Здесь в обе добавляются срок, отзыв и источник. Функции проверки
-- (can_access_course, my_course_ids и др.) этой миграцией НЕ меняются, поэтому поведение школ прежнее:
-- у всех существующих строк срока нет (бессрочно), они не отозваны и выданы вручную.
--
--   expires_at  — до какого момента открыт доступ; null — бессрочно. Просрочка вычисляется при проверке
--                 (expires_at <= now()), отдельного статуса «истёк» в базе нет.
--   revoked_at  — доступ отозван (возврат оплаты и т. п.): курс студенту скрыт, строка и история остаются.
--   source      — откуда выдан: manual (админ в интерфейсе), webhook (внешняя оплата), mcp (внешний агент).
--   granted_by  — админ, выдавший доступ вручную (null для внешних источников).
--
-- Журнал access_events хранит историю выдач, продлений и отзывов и защищает от дублей внешних заказов:
-- повторный вебхук с тем же external_ref не создаёт второе событие.

-- ───────────────────────── Колонки доступа ─────────────────────────

alter table public.course_enrollments
  add column expires_at timestamptz,
  add column revoked_at timestamptz,
  add column source text not null default 'manual' check (source in ('manual', 'webhook', 'mcp')),
  add column granted_by uuid references auth.users (id) on delete set null;

alter table public.stream_members
  add column expires_at timestamptz,
  add column revoked_at timestamptz,
  add column source text not null default 'manual' check (source in ('manual', 'webhook', 'mcp')),
  add column granted_by uuid references auth.users (id) on delete set null;

-- ───────────────────────── Ссылка «Продлить доступ» ─────────────────────────

-- Куда ведёт кнопка у студента с истёкшим сроком. Пусто — студент увидит «Обратитесь к администратору».
-- Менять её может админ школы: у него уже есть право update на courses.
alter table public.courses
  add column renew_url text check (renew_url is null or (length(renew_url) <= 500 and renew_url ~* '^https?://[^\s]+$'));

-- ───────────────────────── Журнал доступа ─────────────────────────

-- Ровно одно из course_id / stream_id: событие относится либо к личному назначению, либо к потоку.
-- user_id без внешнего ключа: история остаётся, даже если студента потом удалили из школы.
create table public.access_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  user_id uuid not null,
  course_id uuid,
  stream_id uuid,
  action text not null check (action in ('grant', 'extend', 'revoke')),
  source text not null check (source in ('manual', 'webhook', 'mcp')),
  external_ref text check (external_ref is null or length(external_ref) between 1 and 200),
  expires_at timestamptz,
  actor uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((course_id is null) <> (stream_id is null)),
  foreign key (course_id, school_id) references public.courses (id, school_id) on delete cascade,
  foreign key (stream_id, school_id) references public.streams (id, school_id) on delete cascade
);
create index on public.access_events (school_id, created_at desc);
create index on public.access_events (school_id, user_id, created_at desc);
-- Один внешний заказ даёт не больше одного события каждого вида (выдача и возврат по одному номеру — разные).
create unique index access_events_external_once
  on public.access_events (school_id, source, action, external_ref) where external_ref is not null;

alter table public.access_events enable row level security;
create policy access_events_select on public.access_events for select to authenticated
  using (private.is_school_admin(school_id));

-- Пишут только функции базы и Edge Functions (service_role); прямых insert/update/delete у админа нет.
revoke all on public.access_events from anon, authenticated;
grant select on public.access_events to authenticated;
grant all on public.access_events to service_role;
