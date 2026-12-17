-- Роль super: владелец платформы. Заводит школы, меняет тарифы и блокирует школы из панели /super.
-- Роль не связана со школой и не даёт доступа к урокам и данным студентов: все политики школ остаются как были,
-- а super работает только через функции platform_* ниже и Edge Function platform.
-- Назначить super можно только мимо приложения: scripts/create-super.sh.

create table public.platform_admins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;
grant all on public.platform_admins to service_role;

-- Аккаунт числится super. Второй фактор здесь не проверяется: по этому ответу панель решает,
-- показать настройку или ввод кода.
create function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins a where a.user_id = (select auth.uid()));
$$;

-- Отказ, если это не super или вход без второго фактора (aal2).
create function public.require_super() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() or coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2' then
    raise exception 'Нет доступа' using errcode = '42501';
  end if;
end $$;

-- Адрес /super занят панелью. Если школа с таким адресом уже есть, миграция не применится.
alter table public.schools add constraint schools_slug_super check (slug <> 'super');

create function public.platform_schools()
returns table (id uuid, slug text, name text, created_at timestamptz, plan text, period text,
  paid_until timestamptz, is_trial boolean, state text, students bigint, courses bigint, admins jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_super();
  return query
    select s.id, s.slug, s.name, s.created_at, p.plan, p.period, p.paid_until, coalesce(p.is_trial, false),
      private.plan_state(s.id),
      (select count(*) from public.school_memberships m where m.school_id = s.id and m.role = 'student' and m.is_active),
      (select count(*) from public.courses c where c.school_id = s.id),
      coalesce((
        select jsonb_agg(jsonb_build_object('id', m.user_id, 'email', pr.email, 'name', m.full_name, 'active', m.is_active)
          order by m.created_at)
        from public.school_memberships m join public.profiles pr on pr.id = m.user_id
        where m.school_id = s.id and m.role = 'admin'
      ), '[]'::jsonb)
    from public.schools s
    left join public.school_plans p on p.school_id = s.id
    order by s.created_at desc;
end $$;

create function public.platform_payments(p_school uuid)
returns table (id uuid, plan text, term text, amount integer, phone text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_super();
  return query
    select x.id, x.plan, x.term, x.amount, x.phone, x.status, x.created_at
    from public.plan_payments x where x.school_id = p_school
    order by x.created_at desc limit 20;
end $$;

create function public.platform_set_plan(p_slug text, p_plan text, p_term text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_super();
  return public.set_school_plan(p_slug, p_plan, p_term);
end $$;

revoke all on function public.is_platform_admin(), public.require_super(), public.platform_schools(),
  public.platform_payments(uuid), public.platform_set_plan(text, text, text) from public, anon;
grant execute on function public.is_platform_admin(), public.require_super(), public.platform_schools(),
  public.platform_payments(uuid), public.platform_set_plan(text, text, text) to authenticated, service_role;
