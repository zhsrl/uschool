-- История входов: с какого адреса и устройства заходил студент. Пишет только приложение через record_login
-- в момент успешного входа; читает только админ школы.
create table public.login_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  user_id uuid not null,
  ip text check (length(ip) <= 64),
  user_agent text check (length(user_agent) <= 512),
  created_at timestamptz not null default now(),
  foreign key (school_id, user_id) references public.school_memberships (school_id, user_id) on delete cascade
);
create index on public.login_events (school_id, user_id, created_at desc);

alter table public.login_events enable row level security;
revoke all on public.login_events from anon, authenticated;
grant select on public.login_events to authenticated;
create policy login_events_select on public.login_events for select to authenticated
  using (private.is_school_admin(school_id));

-- Запись входа текущего пользователя. Нужна и до смены начального пароля, поэтому проверяем само членство, а не is_school_member.
create function public.record_login(p_school uuid, p_ip text, p_user_agent text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = (select auth.uid()) and m.is_active
  ) then
    raise exception 'Нет доступа к школе' using errcode = '42501';
  end if;
  insert into public.login_events (school_id, user_id, ip, user_agent)
  values (p_school, (select auth.uid()), left(nullif(trim(p_ip), ''), 64), left(nullif(trim(p_user_agent), ''), 512));
end $$;

revoke all on function public.record_login(uuid, text, text) from public, anon;
grant execute on function public.record_login(uuid, text, text) to authenticated, service_role;
