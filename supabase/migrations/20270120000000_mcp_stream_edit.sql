-- MCP: переименовать поток и убрать студента из потока.
--
-- Оба действия уже разрешены роли политиками streams_update и stream_members_delete; здесь они открываются агенту.
-- Структура таблиц не меняется. Откат — supabase/rollback/20270120000000_mcp_stream_edit.sql.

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
  elsif v_action in ('course_enrollments:insert', 'course_enrollments:update', 'stream_members:insert', 'stream_members:update',
    'access_events:insert', 'lesson_videos:insert', 'lesson_videos:update', 'lessons:update',
    'school_memberships:insert', 'stream_invites:insert', 'stream_invites:update', 'stream_invites:delete',
    'lesson_videos:delete') then
    return null;
  end if;
  raise exception 'Это действие недоступно через MCP' using errcode = '42501';
end $$;
