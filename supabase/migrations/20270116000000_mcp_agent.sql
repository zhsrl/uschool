-- MCP: ограничения для агента (Claude, ChatGPT и т. п.), вошедшего от имени человека через OAuth.
--
-- Токен такого входа даёт те же права, что у самого человека, а своих прав (scopes) для инструментов Supabase не умеет.
-- Отличает его только claim client_id. Поэтому всё, чего агенту нельзя, запрещено здесь, а не списком инструментов.
-- Роль человека по-прежнему проверяют обычные политики и функции — эти правила только сужают.
--
-- Агенту можно: читать то, что видит человек (кроме секретов), создавать черновики курсов и уроков, модули и потоки,
-- публиковать курс и урок, выдавать, продлевать и отзывать доступ. Остальная запись запрещена.
--
-- Структура таблиц не меняется. Откат — supabase/rollback/20270116000000_mcp_agent.sql.
--
-- Новой таблице в public нужен тот же триггер agent_guard (это проверяет supabase/tests/rls.sql).

create function private.is_agent() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'client_id', '') <> '';
$$;

-- ───────────────────────── Запись ─────────────────────────

-- Триггер, а не политика: он срабатывает и внутри функций security definer, которые RLS обходят.
-- current_user здесь — роль, выполняющая запрос: 'authenticated' при прямой записи, владелец функции — внутри неё.
create function private.guard_agent() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_action text := tg_table_name || ':' || lower(tg_op);
begin
  if not private.is_agent() then return null; end if;
  if current_user = 'authenticated' then
    if v_action in ('courses:insert', 'courses:update', 'modules:insert', 'lessons:insert', 'lessons:update', 'streams:insert') then
      return null;
    end if;
  -- Внутри функций базы — только то, что пишут grant_access, extend_access и revoke_access.
  elsif v_action in ('course_enrollments:insert', 'course_enrollments:update', 'stream_members:insert', 'stream_members:update',
    'access_events:insert') then
    return null;
  end if;
  raise exception 'Это действие недоступно через MCP' using errcode = '42501';
end $$;

do $$
declare
  t record;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' loop
    execute format('create trigger agent_guard before insert or update or delete on public.%I
      for each statement execute function private.guard_agent()', t.tablename);
  end loop;
end $$;

-- Курс и урок агент создаёт только черновиком, а меняет в них только публикацию.
create function private.guard_agent_drafts() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not private.is_agent() then return new; end if;
  if tg_op = 'INSERT' then
    if new.is_published then
      raise exception 'Через MCP курс и урок создаются черновиком' using errcode = '42501';
    end if;
  elsif not new.is_published or (to_jsonb(new) - 'is_published') is distinct from (to_jsonb(old) - 'is_published') then
    raise exception 'Через MCP можно только опубликовать' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger agent_drafts before insert or update on public.courses
  for each row execute function private.guard_agent_drafts();
create trigger agent_drafts before insert or update on public.lessons
  for each row execute function private.guard_agent_drafts();

-- Действия агента в доступах и журнале помечаются источником «MCP», а не «Вручную».
create function private.mark_agent_source() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_agent() then new.source := 'mcp'; end if;
  return new;
end $$;

create trigger agent_source before insert or update on public.course_enrollments
  for each row execute function private.mark_agent_source();
create trigger agent_source before insert or update on public.stream_members
  for each row execute function private.mark_agent_source();
create trigger agent_source before insert on public.access_events
  for each row execute function private.mark_agent_source();

-- ───────────────────────── Чтение секретов ─────────────────────────

create policy agent_hidden on public.school_secrets as restrictive for select to authenticated using (not private.is_agent());
create policy agent_hidden on public.school_api_keys as restrictive for select to authenticated using (not private.is_agent());
create policy agent_hidden on public.lesson_videos as restrictive for select to authenticated using (not private.is_agent());
create policy agent_hidden on public.exercise_contents as restrictive for select to authenticated using (not private.is_agent());
create policy agent_hidden on public.login_events as restrictive for select to authenticated using (not private.is_agent());
create policy agent_hidden on public.plan_payments as restrictive for select to authenticated using (not private.is_agent());
-- Файлы Storage агенту не нужны ни на чтение, ни на запись.
create policy agent_hidden on storage.objects as restrictive for all to authenticated
  using (not private.is_agent()) with check (not private.is_agent());

-- Панель платформы агенту закрыта, даже если вошёл super.
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select not private.is_agent() and exists (select 1 from public.platform_admins a where a.user_id = (select auth.uid()));
$$;

revoke all on function private.is_agent(), private.guard_agent(), private.guard_agent_drafts(), private.mark_agent_source()
  from public, anon;
grant execute on function private.is_agent() to authenticated, service_role;
