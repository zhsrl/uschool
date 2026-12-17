-- Тарифы школ: Lite, Pro, White-label.
--   1) school_plans: тариф школы. Админ школы его только читает (school_usage), меняет владелец платформы
--      (set_school_plan, service_role).
--   2) Lite: 100 активных студентов и 3 курса (черновики тоже). Pro и White-label — без лимитов.
--   3) Срок: paid_until = null — бессрочно. После окончания оплаченного срока 7 дней отсрочки (у пробного
--      периода отсрочки нет), затем новых студентов и курсы добавить нельзя и функции Pro выключаются.
--      Ничего не удаляется, добавленные студенты учатся дальше.
--   4) Свой логотип — только с функциями Pro. Без них файл остаётся, но не показывается.
-- Отказ по тарифу — SQLSTATE US001 с готовым текстом для пользователя.

create table public.school_plans (
  school_id uuid primary key references public.schools (id) on delete cascade,
  plan text not null check (plan in ('lite', 'pro', 'white_label')),
  period text check (period in ('month', 'year')),
  paid_until timestamptz,
  is_trial boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.school_plans enable row level security;
create policy school_plans_select on public.school_plans for select to authenticated
  using (private.is_school_admin(school_id));
revoke all on public.school_plans from anon, authenticated;
grant select on public.school_plans to authenticated;
grant all on public.school_plans to service_role;

-- Школы, заведённые до тарифов, получают бессрочный Pro: у них ничего не должно пропасть.
insert into public.school_plans (school_id, plan) select id, 'pro' from public.schools;

-- Новая школа начинает с 14 дней Pro.
create function private.start_trial() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.school_plans (school_id, plan, paid_until, is_trial)
    values (new.id, 'pro', now() + interval '14 days', true);
  return new;
end $$;
create trigger schools_start_trial after insert on public.schools
  for each row execute function private.start_trial();

-- ───────────────────────── Что разрешает тариф ─────────────────────────

-- active — оплачено; grace — срок вышел, идёт отсрочка; expired — отсрочка кончилась или строки тарифа нет.
create function private.plan_state(p_school uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when p.paid_until is null or now() <= p.paid_until then 'active'
      when not p.is_trial and now() <= p.paid_until + interval '7 days' then 'grace'
      else 'expired'
    end
    from public.school_plans p where p.school_id = p_school
  ), 'expired');
$$;

create function private.has_pro(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.plan_state(p_school) <> 'expired'
    and exists (select 1 from public.school_plans p where p.school_id = p_school and p.plan in ('pro', 'white_label'));
$$;

-- Отказывает, если по тарифу нельзя добавить ещё одного студента или курс.
create function private.require_room(p_school uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_plan text;
begin
  -- Блокировка строки тарифа: два одновременных добавления не проскочат мимо лимита.
  select p.plan into v_plan from public.school_plans p where p.school_id = p_school for update;
  if private.plan_state(p_school) = 'expired' then
    raise exception 'Срок тарифа закончился. Продлите его, чтобы добавлять студентов и курсы.' using errcode = 'US001';
  end if;
  if v_plan <> 'lite' then return; end if;
  if p_kind = 'student' and
     (select count(*) from public.school_memberships m
       where m.school_id = p_school and m.role = 'student' and m.is_active) >= 100 then
    raise exception 'В тарифе Lite не больше 100 студентов. Перейдите на Pro.' using errcode = 'US001';
  end if;
  if p_kind = 'course' and (select count(*) from public.courses c where c.school_id = p_school) >= 3 then
    raise exception 'В тарифе Lite не больше 3 курсов. Перейдите на Pro.' using errcode = 'US001';
  end if;
end $$;

create function private.check_student_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role <> 'student' or not new.is_active then return new; end if;
  if tg_op = 'UPDATE' then
    if old.is_active and old.role = 'student' then return new; end if;
  -- insert … on conflict do nothing запускает триггер и для уже добавленного: он места не занимает.
  elsif exists (select 1 from public.school_memberships m where m.school_id = new.school_id and m.user_id = new.user_id) then
    return new;
  end if;
  perform private.require_room(new.school_id, 'student');
  return new;
end $$;
create trigger memberships_plan_limit before insert or update of is_active, role on public.school_memberships
  for each row execute function private.check_student_limit();

create function private.check_course_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_room(new.school_id, 'course');
  return new;
end $$;
create trigger courses_plan_limit before insert on public.courses
  for each row execute function private.check_course_limit();

-- Поставить логотип можно только с функциями Pro. Убрать — всегда.
create function private.check_logo_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if ((new.logo_url is not null and new.logo_url is distinct from old.logo_url)
      or (new.logo_short_url is not null and new.logo_short_url is distinct from old.logo_short_url))
     and not private.has_pro(new.id) then
    raise exception 'Свой логотип доступен в тарифе Pro.' using errcode = 'US001';
  end if;
  return new;
end $$;
create trigger schools_logo_plan before update of logo_url, logo_short_url on public.schools
  for each row execute function private.check_logo_plan();

revoke all on function
  private.start_trial(), private.plan_state(uuid), private.has_pro(uuid), private.require_room(uuid, text),
  private.check_student_limit(), private.check_course_limit(), private.check_logo_plan()
  from public, anon, authenticated;

create or replace function public.get_school_public(p_slug text)
returns table (id uuid, slug text, name text, description text, promo_image_url text, logo_url text, logo_short_url text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.slug, s.name, s.description, s.promo_image_url,
    case when private.has_pro(s.id) then s.logo_url end,
    case when private.has_pro(s.id) then s.logo_short_url end
  from public.schools s where s.slug = p_slug;
$$;

-- ───────────────────────── Приглашения при полной школе ─────────────────────────

-- Как раньше, но если мест нет, приглашение остаётся непринятым, а сохранение списка не падает целиком.
create or replace function private.apply_invites(p_user uuid, p_email text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  invite record;
  applied integer := 0;
begin
  for invite in
    select i.stream_id, i.school_id from public.stream_invites i
    where i.email = lower(p_email) and i.accepted_at is null
    for update
  loop
    begin
      insert into public.school_memberships (school_id, user_id, role) values (invite.school_id, p_user, 'student')
        on conflict do nothing;
      insert into public.stream_members (stream_id, school_id, user_id) values (invite.stream_id, invite.school_id, p_user)
        on conflict do nothing;
      update public.stream_invites set accepted_at = now()
        where stream_id = invite.stream_id and email = lower(p_email);
      applied := applied + 1;
    exception when sqlstate 'US001' then
      null;
    end;
  end loop;
  return applied;
end $$;

-- ───────────────────────── Для приложения и владельца платформы ─────────────────────────

-- Тариф и расход лимитов для админки. Лимит null — без ограничения.
create function public.school_usage(p_school uuid)
returns table (plan text, period text, paid_until timestamptz, is_trial boolean, state text, has_pro boolean,
  students bigint, student_limit integer, courses bigint, course_limit integer)
language sql stable security definer set search_path = '' as $$
  select p.plan, p.period, p.paid_until, p.is_trial, private.plan_state(p_school), private.has_pro(p_school),
    (select count(*) from public.school_memberships m where m.school_id = p_school and m.role = 'student' and m.is_active),
    case when p.plan = 'lite' then 100 end,
    (select count(*) from public.courses c where c.school_id = p_school),
    case when p.plan = 'lite' then 3 end
  from public.school_plans p
  where p.school_id = p_school and private.is_school_admin(p_school);
$$;

-- Включить или продлить тариф. p_term: month, year или forever. Продление того же оплаченного тарифа
-- прибавляется к остатку срока. Возвращает новый срок (null — бессрочно).
create function public.set_school_plan(p_slug text, p_plan text, p_term text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_from timestamptz := now();
  v_until timestamptz;
begin
  select s.id into v_school from public.schools s where s.slug = p_slug;
  if v_school is null then raise exception 'Школа % не найдена', p_slug; end if;
  if p_term is null or p_term not in ('month', 'year', 'forever') then raise exception 'Срок: month, year или forever'; end if;

  select greatest(p.paid_until, v_from) into v_from from public.school_plans p
    where p.school_id = v_school and p.plan = p_plan and not p.is_trial;
  v_from := coalesce(v_from, now());
  v_until := case p_term when 'month' then v_from + interval '1 month' when 'year' then v_from + interval '1 year' end;

  insert into public.school_plans (school_id, plan, period, paid_until)
    values (v_school, p_plan, nullif(p_term, 'forever'), v_until)
    on conflict (school_id) do update
      set plan = excluded.plan, period = excluded.period, paid_until = excluded.paid_until,
          is_trial = false, updated_at = now();
  return v_until;
end $$;

revoke all on function public.school_usage(uuid), public.set_school_plan(text, text, text)
  from public, anon, authenticated;
grant execute on function public.school_usage(uuid) to authenticated, service_role;
grant execute on function public.set_school_plan(text, text, text) to service_role;
