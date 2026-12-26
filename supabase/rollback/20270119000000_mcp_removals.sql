-- Откат 20270119000000_mcp_removals (вручную). Затем задеплоить прежнюю функцию mcp и отметить миграцию отменённой:
--   supabase db query --remote --file supabase/rollback/20270119000000_mcp_removals.sql
--   supabase migration repair --remote --status reverted 20270119000000

drop function if exists public.remove_stream_invites(uuid, text[]);
drop function if exists public.remove_lesson_youtube(uuid);

create or replace function private.guard_agent() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_action text := tg_table_name || ':' || lower(tg_op);
begin
  if not private.is_agent() then return null; end if;
  if current_user = 'authenticated' then
    if v_action in ('courses:insert', 'courses:update', 'modules:insert', 'lessons:insert', 'lessons:update', 'streams:insert', 'stream_courses:insert') then
      return null;
    end if;
  elsif v_action in ('course_enrollments:insert', 'course_enrollments:update', 'stream_members:insert', 'stream_members:update',
    'access_events:insert', 'lesson_videos:insert', 'lesson_videos:update', 'lessons:update',
    'school_memberships:insert', 'stream_invites:insert', 'stream_invites:update') then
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
    return new;
  end if;
  -- set_lesson_youtube (внутри неё current_user — владелец функции) меняет только провайдера видео.
  if tg_table_name = 'lessons' and current_user <> 'authenticated'
    and to_jsonb(new) ->> 'video_provider' = 'youtube'
    and (to_jsonb(new) - 'video_provider') = (to_jsonb(old) - 'video_provider') then
    return new;
  end if;
  if not new.is_published or (to_jsonb(new) - 'is_published') is distinct from (to_jsonb(old) - 'is_published') then
    raise exception 'Через MCP можно только опубликовать' using errcode = '42501';
  end if;
  return new;
end $$;
