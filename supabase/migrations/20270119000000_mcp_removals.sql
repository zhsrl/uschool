-- MCP: обратные действия — убрать курс из потока, email из списка, видео YouTube из урока, снять с публикации.
--
-- Всё обратимо: курсы, уроки, потоки и студенты агент по-прежнему не удаляет.
-- Структура таблиц не меняется. Откат — supabase/rollback/20270119000000_mcp_removals.sql.

create function public.remove_stream_invites(p_stream uuid, p_emails text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  removed integer;
begin
  select s.school_id into v_school from public.streams s where s.id = p_stream;
  if v_school is null or not private.has_permission(v_school, 'students') then
    raise exception 'Поток не найден или нет прав' using errcode = '42501';
  end if;
  delete from public.stream_invites i
    where i.stream_id = p_stream and i.email in (select lower(btrim(e)) from unnest(p_emails) e);
  get diagnostics removed = row_count;
  return removed;
end $$;

-- Загруженное видео Kinescope убирают только в админке: там удаляется и сам файл.
create function public.remove_lesson_youtube(p_lesson uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_lesson public.lessons;
begin
  select * into v_lesson from public.lessons where id = p_lesson for update;
  if not found or not private.has_permission(v_lesson.school_id, 'content') then
    raise exception 'Урок не найден или нет прав' using errcode = '42501';
  end if;
  if v_lesson.video_provider is distinct from 'youtube' then
    raise exception 'В уроке нет видео YouTube' using errcode = '23514';
  end if;
  delete from public.lesson_videos where lesson_id = v_lesson.id;
  update public.lessons set video_provider = null where id = v_lesson.id;
end $$;

revoke all on function public.remove_stream_invites(uuid, text[]), public.remove_lesson_youtube(uuid) from public, anon;
grant execute on function public.remove_stream_invites(uuid, text[]), public.remove_lesson_youtube(uuid) to authenticated, service_role;

create or replace function private.guard_agent() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_action text := tg_table_name || ':' || lower(tg_op);
begin
  if not private.is_agent() then return null; end if;
  if current_user = 'authenticated' then
    if v_action in ('courses:insert', 'courses:update', 'modules:insert', 'lessons:insert', 'lessons:update', 'streams:insert', 'stream_courses:insert', 'stream_courses:delete') then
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
  -- set_lesson_youtube и remove_lesson_youtube (внутри них current_user — владелец функции) меняют только провайдера видео.
  if tg_table_name = 'lessons' and current_user <> 'authenticated'
    and coalesce(to_jsonb(new) ->> 'video_provider', 'youtube') = 'youtube'
    and coalesce(to_jsonb(old) ->> 'video_provider', 'youtube') = 'youtube'
    and (to_jsonb(new) - 'video_provider') = (to_jsonb(old) - 'video_provider') then
    return new;
  end if;
  if (to_jsonb(new) - 'is_published') is distinct from (to_jsonb(old) - 'is_published') then
    raise exception 'Через MCP можно только опубликовать или снять с публикации' using errcode = '42501';
  end if;
  return new;
end $$;
