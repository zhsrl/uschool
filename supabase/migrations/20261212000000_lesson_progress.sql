-- Успеваемость: где студент остановился и какие уроки прошёл.
create table public.lesson_progress (
  school_id uuid not null,
  user_id uuid not null,
  lesson_id uuid not null,
  position_seconds integer not null default 0 check (position_seconds >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id),
  foreign key (lesson_id, school_id) references public.lessons (id, school_id) on delete cascade,
  foreign key (school_id, user_id) references public.school_memberships (school_id, user_id) on delete cascade
);
create index on public.lesson_progress (school_id, user_id, updated_at desc);
create index on public.lesson_progress (lesson_id);

alter table public.lesson_progress enable row level security;

create policy lesson_progress_select on public.lesson_progress for select to authenticated
  using (user_id = (select auth.uid()) or private.is_school_admin(school_id));

revoke all on public.lesson_progress from anon, authenticated;
grant select on public.lesson_progress to authenticated;
grant all on public.lesson_progress to service_role;

-- Писать напрямую нельзя: функция берёт пользователя из токена, школу из урока и проверяет доступ.
-- Прогресс ведётся только у студентов. Позиция null = «урок открыт», прежняя позиция сохраняется.
create function public.track_lesson(
  p_lesson uuid,
  p_position integer default null,
  p_duration integer default null,
  p_completed boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_school uuid;
  v_done boolean;
begin
  select l.school_id into v_school
  from public.lessons l
  join public.school_memberships m
    on m.school_id = l.school_id and m.user_id = v_user and m.is_active and m.role = 'student'
  where l.id = p_lesson and private.can_access_lesson(l.id);
  if v_school is null then
    return;
  end if;

  v_done := coalesce(p_completed, false)
    or (coalesce(p_duration, 0) > 0 and coalesce(p_position, 0) >= p_duration * 0.9);

  insert into public.lesson_progress as p
    (school_id, user_id, lesson_id, position_seconds, duration_seconds, completed_at)
  values
    (v_school, v_user, p_lesson, greatest(coalesce(p_position, 0), 0), greatest(coalesce(p_duration, 0), 0),
     case when v_done then now() end)
  on conflict (user_id, lesson_id) do update set
    position_seconds = case when p_position is null then p.position_seconds else excluded.position_seconds end,
    duration_seconds = case when coalesce(p_duration, 0) > 0 then excluded.duration_seconds else p.duration_seconds end,
    completed_at = coalesce(p.completed_at, excluded.completed_at),
    updated_at = now();
end $$;

revoke all on function public.track_lesson(uuid, integer, integer, boolean) from public;
grant execute on function public.track_lesson(uuid, integer, integer, boolean) to authenticated, service_role;
