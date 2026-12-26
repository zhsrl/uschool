-- Откат 20270122000000_mcp_stream_delete (вручную). Затем задеплоить прежнюю функцию mcp и отметить миграцию отменённой:
--   supabase db query --remote --file supabase/rollback/20270122000000_mcp_stream_delete.sql
--   supabase migration repair --remote --status reverted 20270122000000

create or replace function private.guard_agent() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_action text := tg_table_name || ':' || lower(tg_op);
begin
  if not private.is_agent() then return null; end if;
  if current_user = 'authenticated' then
    if v_action in ('courses:insert', 'courses:update', 'modules:insert', 'lessons:insert', 'lessons:update', 'streams:insert', 'streams:update',
      'stream_courses:insert', 'stream_courses:delete', 'stream_members:delete') then
      return null;
    end if;
  -- Каскадные удаления вслед за разрешённым (например, записи человека после remove_staff).
  elsif (tg_op = 'DELETE' and pg_trigger_depth() > 1)
    or v_action in ('course_enrollments:insert', 'course_enrollments:update', 'stream_members:insert', 'stream_members:update',
    'access_events:insert', 'lesson_videos:insert', 'lesson_videos:update', 'lessons:update',
    'school_memberships:insert', 'stream_invites:insert', 'stream_invites:update', 'stream_invites:delete',
    'lesson_videos:delete', 'school_memberships:delete') then
    return null;
  end if;
  raise exception 'Это действие недоступно через MCP' using errcode = '42501';
end $$;
