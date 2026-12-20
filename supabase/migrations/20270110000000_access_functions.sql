-- Выдача, продление и отзыв доступа (этап 3). Единственное место, которое пишет срок, отзыв и журнал.
--
-- Цель — одна точка для всех способов выдачи: админка, раздел «Доступы» и внешняя оплата (вебхук, MCP) вызывают
-- одни и те же правила. Источник доступа — личное назначение (course_id) или поток (stream_id), ровно одно из двух.
-- Одна строка на пару «студент — курс» или «студент — поток»: повторная выдача обновляет срок, а не плодит записи.
--
-- Админ школы (authenticated):
--   grant_access   — выдать или задать срок точно (null — бессрочно); снимает отзыв;
--   extend_access  — продлить: на интервал от текущего срока (или от сегодня, если срок вышел) либо до даты;
--   revoke_access  — отозвать: строка и история остаются, курс скрывается.
-- Внешняя оплата (только service_role, Edge Function после проверки ключа школы):
--   external_grant_access  — выдать по заказу; повтор заказа ничего не меняет; доступ только удлиняется;
--   external_revoke_access — отозвать по заказу (возврат оплаты); повтор ничего не меняет.
--
-- Лимит тарифа здесь не проверяется: он считает студентов школы при создании участия (school_memberships), а доступ
-- выдаётся уже существующему участнику. Создание аккаунта по email делает Edge Function (этап 6) и упирается в лимит там.
-- Интервалы «месяц», «год» считаются в поясе Asia/Almaty, как и остальные даты школы.

-- ───────────────────────── Внутренние помощники ─────────────────────────

-- Школа цели: курса или потока. Ровно одно из двух должно быть указано. Нет такой цели — null.
create function private.access_target_school(p_course uuid, p_stream uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_school uuid;
begin
  if (p_course is null) = (p_stream is null) then
    raise exception 'Укажите курс или поток' using errcode = '23514';
  end if;
  if p_course is not null then
    select c.school_id into v_school from public.courses c where c.id = p_course;
  else
    select s.school_id into v_school from public.streams s where s.id = p_stream;
  end if;
  return v_school;
end $$;

-- Доступ выдаётся только студенту этой школы.
create function private.require_access_student(p_school uuid, p_user uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.school_memberships m where m.school_id = p_school and m.user_id = p_user and m.role = 'student'
  ) then
    raise exception 'Студент не найден в школе' using errcode = '23514';
  end if;
end $$;

-- Текущая строка доступа: есть ли она, срок и отзыв.
create function private.load_access(p_course uuid, p_stream uuid, p_user uuid,
  out v_found boolean, out v_expires timestamptz, out v_revoked timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_course is not null then
    select true, e.expires_at, e.revoked_at into v_found, v_expires, v_revoked
    from public.course_enrollments e where e.course_id = p_course and e.user_id = p_user;
  else
    select true, m.expires_at, m.revoked_at into v_found, v_expires, v_revoked
    from public.stream_members m where m.stream_id = p_stream and m.user_id = p_user;
  end if;
  v_found := coalesce(v_found, false);
end $$;

-- Создаёт или обновляет строку: задаёт срок, снимает отзыв, запоминает источник.
create function private.put_access(p_school uuid, p_user uuid, p_course uuid, p_stream uuid,
  p_expires timestamptz, p_source text, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_course is not null then
    insert into public.course_enrollments (school_id, course_id, user_id, expires_at, revoked_at, source, granted_by)
    values (p_school, p_course, p_user, p_expires, null, p_source, p_actor)
    on conflict (course_id, user_id) do update
      set expires_at = excluded.expires_at, revoked_at = null, source = excluded.source, granted_by = excluded.granted_by;
  else
    insert into public.stream_members (stream_id, school_id, user_id, expires_at, revoked_at, source, granted_by)
    values (p_stream, p_school, p_user, p_expires, null, p_source, p_actor)
    on conflict (stream_id, user_id) do update
      set expires_at = excluded.expires_at, revoked_at = null, source = excluded.source, granted_by = excluded.granted_by;
  end if;
end $$;

-- Отзыв: строка остаётся, меняется только revoked_at.
create function private.mark_revoked(p_course uuid, p_stream uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_course is not null then
    update public.course_enrollments set revoked_at = coalesce(revoked_at, now())
    where course_id = p_course and user_id = p_user;
  else
    update public.stream_members set revoked_at = coalesce(revoked_at, now())
    where stream_id = p_stream and user_id = p_user;
  end if;
end $$;

-- Запись в журнал. false — такое внешнее событие уже было (повтор заказа), ничего не записано.
create function private.log_access(p_school uuid, p_user uuid, p_course uuid, p_stream uuid, p_action text,
  p_source text, p_ref text, p_expires timestamptz, p_actor uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_rows integer;
begin
  insert into public.access_events (school_id, user_id, course_id, stream_id, action, source, external_ref, expires_at, actor)
  values (p_school, p_user, p_course, p_stream, p_action, p_source, p_ref, p_expires, p_actor)
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end $$;

-- Прибавляет интервал в поясе школы: «1 месяц» от 31 января — это конец февраля, а не 3 марта по UTC.
create function private.add_school_interval(p_from timestamptz, p_add interval) returns timestamptz
language sql stable set search_path = '' as $$
  select ((p_from at time zone 'Asia/Almaty') + p_add) at time zone 'Asia/Almaty';
$$;

-- ───────────────────────── Админ школы ─────────────────────────

-- Выдать или задать срок точно. p_expires_at = null — бессрочно; иначе дата в будущем.
create function public.grant_access(p_user uuid, p_course uuid default null, p_stream uuid default null,
  p_expires_at timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := private.access_target_school(p_course, p_stream);
  v_found boolean;
  v_expires timestamptz;
  v_revoked timestamptz;
begin
  if v_school is null or not private.is_school_admin(v_school) then
    raise exception 'Нет прав администратора' using errcode = '42501';
  end if;
  perform private.require_access_student(v_school, p_user);
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'Срок доступа должен быть в будущем' using errcode = '23514';
  end if;

  select * into v_found, v_expires, v_revoked from private.load_access(p_course, p_stream, p_user);
  perform private.put_access(v_school, p_user, p_course, p_stream, p_expires_at, 'manual', (select auth.uid()));
  perform private.log_access(v_school, p_user, p_course, p_stream,
    case when v_found and v_revoked is null then 'extend' else 'grant' end,
    'manual', null, p_expires_at, (select auth.uid()));
end $$;

-- Продлить. Ровно одно из двух: p_add (интервал от текущего срока, а если срок вышел или доступ отозван — от
-- сегодня) или p_until (точная дата). Бессрочный доступ продлевать не нужно. Возвращает новый срок.
create function public.extend_access(p_user uuid, p_course uuid default null, p_stream uuid default null,
  p_add interval default null, p_until timestamptz default null) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := private.access_target_school(p_course, p_stream);
  v_found boolean;
  v_expires timestamptz;
  v_revoked timestamptz;
  v_new timestamptz;
begin
  if v_school is null or not private.is_school_admin(v_school) then
    raise exception 'Нет прав администратора' using errcode = '42501';
  end if;
  if (p_add is null) = (p_until is null) then
    raise exception 'Укажите срок продления: интервал или дату' using errcode = '23514';
  end if;
  select * into v_found, v_expires, v_revoked from private.load_access(p_course, p_stream, p_user);
  if not v_found then
    raise exception 'Доступа нет: сначала выдайте его' using errcode = '23514';
  end if;

  if p_until is not null then
    if p_until <= now() then raise exception 'Срок доступа должен быть в будущем' using errcode = '23514'; end if;
    v_new := p_until;
  else
    if p_add <= interval '0' then raise exception 'Срок продления должен быть положительным' using errcode = '23514'; end if;
    if v_revoked is null and v_expires is null then
      raise exception 'Доступ уже бессрочный' using errcode = '23514';
    end if;
    v_new := private.add_school_interval(
      case when v_revoked is null and v_expires > now() then v_expires else now() end, p_add);
  end if;

  perform private.put_access(v_school, p_user, p_course, p_stream, v_new, 'manual', (select auth.uid()));
  perform private.log_access(v_school, p_user, p_course, p_stream, 'extend', 'manual', null, v_new, (select auth.uid()));
  return v_new;
end $$;

-- Отозвать доступ: курс скрывается, строка и история остаются.
create function public.revoke_access(p_user uuid, p_course uuid default null, p_stream uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := private.access_target_school(p_course, p_stream);
  v_found boolean;
  v_expires timestamptz;
  v_revoked timestamptz;
begin
  if v_school is null or not private.is_school_admin(v_school) then
    raise exception 'Нет прав администратора' using errcode = '42501';
  end if;
  select * into v_found, v_expires, v_revoked from private.load_access(p_course, p_stream, p_user);
  if not v_found then
    raise exception 'Доступа нет' using errcode = '23514';
  end if;
  if v_revoked is not null then return; end if;

  perform private.mark_revoked(p_course, p_stream, p_user);
  perform private.log_access(v_school, p_user, p_course, p_stream, 'revoke', 'manual', null, v_expires, (select auth.uid()));
end $$;

-- ───────────────────────── Внешняя оплата (service_role) ─────────────────────────

-- Выдать по заказу. Срок: p_duration (интервал от текущего срока или от сегодня), p_expires_at (дата) или ничего
-- (бессрочно). Доступ только удлиняется: покупка на месяц не сократит бессрочный и не отодвинет более поздний срок.
-- Повтор заказа (тот же source и external_ref) ничего не меняет и отвечает 'duplicate'.
-- Ответ: created — доступа не было; restored — был отозван; extended — продлён; duplicate — заказ уже учтён.
create function public.external_grant_access(p_school uuid, p_user uuid, p_source text, p_external_ref text,
  p_course uuid default null, p_stream uuid default null, p_expires_at timestamptz default null,
  p_duration interval default null) returns table (result text, access_expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_found boolean;
  v_expires timestamptz;
  v_revoked timestamptz;
  v_new timestamptz;
  v_base timestamptz;
begin
  if p_source not in ('webhook', 'mcp') then
    raise exception 'Неизвестный источник' using errcode = '23514';
  end if;
  if p_external_ref is null or btrim(p_external_ref) = '' or length(p_external_ref) > 200 then
    raise exception 'Нужен номер заказа (до 200 символов)' using errcode = '23514';
  end if;
  if p_expires_at is not null and p_duration is not null then
    raise exception 'Укажите либо дату, либо длительность' using errcode = '23514';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'Срок доступа должен быть в будущем' using errcode = '23514';
  end if;
  if p_duration is not null and p_duration <= interval '0' then
    raise exception 'Длительность должна быть положительной' using errcode = '23514';
  end if;
  if private.access_target_school(p_course, p_stream) is distinct from p_school then
    raise exception 'Курс или поток не найден в этой школе' using errcode = '23514';
  end if;
  if public.is_school_blocked(p_school) then
    raise exception 'Школа приостановлена. Обратитесь в поддержку uschool.' using errcode = 'US001';
  end if;
  perform private.require_access_student(p_school, p_user);

  select * into v_found, v_expires, v_revoked from private.load_access(p_course, p_stream, p_user);

  if v_found and v_revoked is null and v_expires is null then
    v_new := null; -- уже бессрочно: не сокращаем
  elsif p_duration is not null then
    v_base := case when v_found and v_revoked is null and v_expires > now() then v_expires else now() end;
    v_new := private.add_school_interval(v_base, p_duration);
  elsif p_expires_at is not null then
    -- greatest пропускает null, поэтому у нового доступа остаётся запрошенная дата
    v_new := greatest(p_expires_at, case when v_found and v_revoked is null then v_expires end);
  else
    v_new := null; -- бессрочно
  end if;

  if not private.log_access(p_school, p_user, p_course, p_stream, 'grant', p_source, btrim(p_external_ref), v_new, null) then
    return query select 'duplicate'::text, v_expires;
    return;
  end if;
  perform private.put_access(p_school, p_user, p_course, p_stream, v_new, p_source, null);
  return query select
    case when not v_found then 'created' when v_revoked is not null then 'restored' else 'extended' end,
    v_new;
end $$;

-- Отозвать по заказу (возврат оплаты). Ответ: revoked, duplicate (заказ уже отозван), not_found (доступа нет).
create function public.external_revoke_access(p_school uuid, p_user uuid, p_source text, p_external_ref text,
  p_course uuid default null, p_stream uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_found boolean;
  v_expires timestamptz;
  v_revoked timestamptz;
begin
  if p_source not in ('webhook', 'mcp') then
    raise exception 'Неизвестный источник' using errcode = '23514';
  end if;
  if p_external_ref is null or btrim(p_external_ref) = '' or length(p_external_ref) > 200 then
    raise exception 'Нужен номер заказа (до 200 символов)' using errcode = '23514';
  end if;
  if private.access_target_school(p_course, p_stream) is distinct from p_school then
    raise exception 'Курс или поток не найден в этой школе' using errcode = '23514';
  end if;
  if public.is_school_blocked(p_school) then
    raise exception 'Школа приостановлена. Обратитесь в поддержку uschool.' using errcode = 'US001';
  end if;

  select * into v_found, v_expires, v_revoked from private.load_access(p_course, p_stream, p_user);
  if not v_found then return 'not_found'; end if;
  if not private.log_access(p_school, p_user, p_course, p_stream, 'revoke', p_source, btrim(p_external_ref), v_expires, null) then
    return 'duplicate';
  end if;
  perform private.mark_revoked(p_course, p_stream, p_user);
  return 'revoked';
end $$;

-- ───────────────────────── Права ─────────────────────────

revoke all on function
  private.access_target_school(uuid, uuid), private.require_access_student(uuid, uuid),
  private.load_access(uuid, uuid, uuid), private.put_access(uuid, uuid, uuid, uuid, timestamptz, text, uuid),
  private.mark_revoked(uuid, uuid, uuid), private.log_access(uuid, uuid, uuid, uuid, text, text, text, timestamptz, uuid),
  private.add_school_interval(timestamptz, interval)
  from public, anon, authenticated;

revoke all on function
  public.grant_access(uuid, uuid, uuid, timestamptz), public.extend_access(uuid, uuid, uuid, interval, timestamptz),
  public.revoke_access(uuid, uuid, uuid)
  from public, anon;
grant execute on function
  public.grant_access(uuid, uuid, uuid, timestamptz), public.extend_access(uuid, uuid, uuid, interval, timestamptz),
  public.revoke_access(uuid, uuid, uuid)
  to authenticated, service_role;

revoke all on function
  public.external_grant_access(uuid, uuid, text, text, uuid, uuid, timestamptz, interval),
  public.external_revoke_access(uuid, uuid, text, text, uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  public.external_grant_access(uuid, uuid, text, text, uuid, uuid, timestamptz, interval),
  public.external_revoke_access(uuid, uuid, text, text, uuid, uuid)
  to service_role;
