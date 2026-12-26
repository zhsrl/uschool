-- Откат 20270117000000_mcp_youtube (вручную). Затем задеплоить прежнюю функцию mcp и отметить миграцию отменённой:
--   supabase db query --remote --file supabase/rollback/20270117000000_mcp_youtube.sql
--   supabase migration repair --remote --status reverted 20270117000000
-- Уже добавленные ссылки на видео остаются.

drop function if exists public.set_lesson_youtube(uuid, text);

create or replace function private.guard_agent() returns trigger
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

create or replace function private.guard_agent_drafts() returns trigger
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

