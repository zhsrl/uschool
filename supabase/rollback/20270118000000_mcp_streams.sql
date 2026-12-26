-- Откат 20270118000000_mcp_streams (вручную). Затем задеплоить прежнюю функцию mcp и отметить миграцию отменённой:
--   supabase db query --remote --file supabase/rollback/20270118000000_mcp_streams.sql
--   supabase migration repair --remote --status reverted 20270118000000
-- Уже добавленные курсы и email остаются.

drop trigger if exists agent_students on public.school_memberships;
drop function if exists private.guard_agent_students();
drop function if exists public.add_stream_invites(uuid, text[]);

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
  elsif v_action in ('course_enrollments:insert', 'course_enrollments:update', 'stream_members:insert', 'stream_members:update',
    'access_events:insert', 'lesson_videos:insert', 'lesson_videos:update', 'lessons:update') then
    return null;
  end if;
  raise exception 'Это действие недоступно через MCP' using errcode = '42501';
end $$;
