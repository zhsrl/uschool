-- MCP: агент может привязать к уроку ссылку YouTube — только через set_lesson_youtube.
--
-- Добавить видео можно в урок без видео; заменить — только в черновике и только ссылку YouTube.
-- Загруженное видео Kinescope агент не заменяет и не убирает. Прочитать источник видео агент по-прежнему не может.
-- Структура таблиц не меняется. Откат — supabase/rollback/20270117000000_mcp_youtube.sql.

create function public.set_lesson_youtube(p_lesson uuid, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_lesson public.lessons;
begin
  select * into v_lesson from public.lessons where id = p_lesson for update;
  if not found or not private.has_permission(v_lesson.school_id, 'content') then
    raise exception 'Урок не найден или нет прав' using errcode = '42501';
  end if;
  if p_url is null or length(p_url) > 500
    or p_url !~ '^https://((www|m)\.)?(youtube\.com/(watch\?([^#]*&)?v=|embed/|shorts/|live/)|youtube-nocookie\.com/(watch\?([^#]*&)?v=|embed/)|youtu\.be/)[A-Za-z0-9_-]{11}([?&#/]|$)' then
    raise exception 'Нужна ссылка на видео YouTube' using errcode = '23514';
  end if;
  if v_lesson.video_provider = 'kinescope' then
    raise exception 'В уроке загруженное видео, его заменяют только в админке' using errcode = '42501';
  end if;
  if v_lesson.video_provider is not null and v_lesson.is_published then
    raise exception 'Урок опубликован: видео в нём заменяют только в админке' using errcode = '42501';
  end if;
  insert into public.lesson_videos (lesson_id, school_id, video_url) values (v_lesson.id, v_lesson.school_id, p_url)
    on conflict (lesson_id) do update set video_url = excluded.video_url;
  update public.lessons set video_provider = 'youtube' where id = v_lesson.id;
end $$;

revoke all on function public.set_lesson_youtube(uuid, text) from public, anon;
grant execute on function public.set_lesson_youtube(uuid, text) to authenticated, service_role;

-- Внутри функций базы агенту теперь доступны ещё видео урока и строка урока (что в ней можно менять, решает agent_drafts).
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
