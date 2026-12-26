-- MCP: агент может добавить курсы в поток и email в список приглашённых (только дополнить, не убрать).
--
-- Email из списка с уже существующим аккаунтом сразу попадает в поток, остальные регистрируются сами по коду потока.
-- Внутри функций базы агенту открыта вставка в school_memberships, но только студента (agent_students).
-- Структура таблиц не меняется. Откат — supabase/rollback/20270118000000_mcp_streams.sql.

create function public.add_stream_invites(p_stream uuid, p_emails text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_emails text[];
  fresh record;
  v_user uuid;
  added integer := 0;
  attached integer := 0;
begin
  select s.school_id into v_school from public.streams s where s.id = p_stream;
  if v_school is null or not private.has_permission(v_school, 'students') then
    raise exception 'Поток не найден или нет прав' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct lower(btrim(e))), '{}') into v_emails from unnest(p_emails) e where btrim(e) <> '';
  if exists (select 1 from unnest(v_emails) e where e !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(e) > 254) then
    raise exception 'В списке есть некорректный email' using errcode = '23514';
  end if;
  if (select count(*) from (
        select i.email from public.stream_invites i where i.stream_id = p_stream union select unnest(v_emails)
      ) all_emails) > 2000 then
    raise exception 'Слишком много адресов (максимум 2000)' using errcode = '23514';
  end if;

  for fresh in
    insert into public.stream_invites (stream_id, school_id, email) select p_stream, v_school, e from unnest(v_emails) e
    on conflict do nothing returning email
  loop
    added := added + 1;
    select p.id into v_user from public.profiles p where lower(p.email) = fresh.email;
    if v_user is not null then
      attached := attached + private.apply_invites(v_user, fresh.email);
    end if;
  end loop;
  return jsonb_build_object('added', added, 'joined', attached);
end $$;

revoke all on function public.add_stream_invites(uuid, text[]) from public, anon;
grant execute on function public.add_stream_invites(uuid, text[]) to authenticated, service_role;

create function private.guard_agent_students() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_agent() and new.role <> 'student' then
    raise exception 'Команду школы через MCP не меняют' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.guard_agent_students() from public, anon;

create trigger agent_students before insert on public.school_memberships
  for each row execute function private.guard_agent_students();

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
