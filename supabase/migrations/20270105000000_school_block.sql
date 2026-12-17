-- Блокировка школы владельцем платформы. Данные не удаляются: админ и студенты теряют доступ, пока школа
-- заблокирована. Отдельная таблица, а не колонка в schools: админ школы не должен иметь возможности её менять.
-- Проверка сертификата по ссылке продолжает работать: выданный документ остаётся действительным.

create table public.school_blocks (
  school_id uuid primary key references public.schools (id) on delete cascade,
  blocked_at timestamptz not null default now()
);
alter table public.school_blocks enable row level security;
revoke all on public.school_blocks from anon, authenticated;
grant all on public.school_blocks to service_role;

create function public.is_school_blocked(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.school_blocks b where b.school_id = p_school);
$$;
revoke all on function public.is_school_blocked(uuid) from public;
grant execute on function public.is_school_blocked(uuid) to anon, authenticated, service_role;

-- На этих двух функциях держатся политики, Storage и почти все функции базы.
create or replace function private.is_school_member(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = (select auth.uid()) and m.is_active
  ) and not private.must_change_password() and not public.is_school_blocked(p_school);
$$;

create or replace function private.is_school_admin(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = (select auth.uid()) and m.is_active and m.role = 'admin'
  ) and not public.is_school_blocked(p_school);
$$;

-- Функции, которые читают участие напрямую и мимо проверок выше, закрываются триггерами на своих таблицах.
create function private.reject_blocked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_school_blocked(new.school_id) then
    raise exception 'Школа приостановлена. Обратитесь в поддержку uschool.' using errcode = 'US001';
  end if;
  return new;
end $$;
revoke all on function private.reject_blocked() from public, anon, authenticated;

-- Новые участники (ручное добавление и регистрация по коду потока), история входов и счета за тариф.
create trigger memberships_blocked before insert on public.school_memberships
  for each row execute function private.reject_blocked();
create trigger login_events_blocked before insert on public.login_events
  for each row execute function private.reject_blocked();
create trigger plan_payments_blocked before insert on public.plan_payments
  for each row execute function private.reject_blocked();

create function public.platform_set_blocked(p_school uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_super();
  if p_blocked then
    insert into public.school_blocks (school_id) values (p_school) on conflict do nothing;
  else
    delete from public.school_blocks where school_id = p_school;
  end if;
end $$;

-- Для списка в панели: какие школы заблокированы.
create function public.platform_blocked() returns table (school_id uuid, blocked_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_super();
  return query select b.school_id, b.blocked_at from public.school_blocks b;
end $$;

revoke all on function public.platform_set_blocked(uuid, boolean), public.platform_blocked() from public, anon;
grant execute on function public.platform_set_blocked(uuid, boolean), public.platform_blocked() to authenticated, service_role;
