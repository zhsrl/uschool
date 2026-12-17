-- Публикация урока и открытие по дате.
-- Неопубликованный или ещё не открытый урок студенту не виден совсем: вместе с ним закрыты видео
-- (Edge Function lesson-media читает урок под студентом), материалы и отметки прохождения.
alter table public.lessons
  add column is_published boolean not null default true,
  add column available_from timestamptz; -- null = сразу

create or replace function private.can_access_lesson(p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    where l.id = p_lesson and (
      private.is_school_admin(l.school_id)
      or (
        private.can_access_module(l.module_id)
        and l.is_published
        and (l.available_from is null or l.available_from <= now())
      )
    )
  );
$$;

drop policy lessons_select on public.lessons;
create policy lessons_select on public.lessons for select to authenticated
  using (
    private.is_school_admin(school_id)
    or (
      private.can_access_module(module_id)
      and is_published
      and (available_from is null or available_from <= now())
    )
  );
