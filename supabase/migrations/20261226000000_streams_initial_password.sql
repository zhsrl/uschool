-- Потоки (группы студентов) и начальный пароль школы.
--   1) Общий начальный пароль школы лежит в school_secrets (читает только админ школы). Студенту при создании
--      он копируется в обычный хеш auth.users: смена пароля в настройках на старых студентов не влияет.
--   2) profiles.must_change_password: пока флаг true, студент не проходит ни одну проверку доступа к школе
--      (is_school_member = false), кроме своей строки членства — её читает страница «Новый пароль».
--      Флаг снимает только Edge Function account после реальной смены пароля.
--   3) Поток = состав (stream_members) + курсы потока (stream_courses) + приглашения по email (stream_invites).
--      Доступ студента к курсу = индивидуальное назначение ∪ курсы всех его потоков.

-- ───────────────────────── Начальный пароль ─────────────────────────

alter table public.profiles add column must_change_password boolean not null default false;

create table public.school_secrets (
  school_id uuid primary key references public.schools (id) on delete cascade,
  initial_password text not null check (length(initial_password) between 8 and 72)
);
alter table public.school_secrets enable row level security;
create policy school_secrets_select on public.school_secrets for select to authenticated
  using (private.is_school_admin(school_id));
create policy school_secrets_insert on public.school_secrets for insert to authenticated
  with check (private.is_school_admin(school_id));
create policy school_secrets_update on public.school_secrets for update to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));
revoke all on public.school_secrets from anon, authenticated;
grant select, insert, update (initial_password) on public.school_secrets to authenticated;
grant all on public.school_secrets to service_role;

create function private.must_change_password() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.must_change_password from public.profiles p where p.id = (select auth.uid())), false);
$$;

-- Пока студент не сменил начальный пароль, школа для него закрыта.
create or replace function private.is_school_member(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = (select auth.uid()) and m.is_active
  ) and not private.must_change_password();
$$;

-- ───────────────────────── Потоки ─────────────────────────

-- Код потока XXXX-XXXX: заглавные буквы и цифры без похожих (0/O, 1/I). 32^8 вариантов.
create function private.new_stream_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  raw text;
  v_code text;
begin
  loop
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    raw := '';
    for i in 0..7 loop
      raw := raw || substr(alphabet, get_byte(bytes, i) % 32 + 1, 1);
    end loop;
    v_code := substr(raw, 1, 4) || '-' || substr(raw, 5, 4);
    exit when not exists (select 1 from public.streams s where s.code = v_code);
  end loop;
  return v_code;
end $$;

create table public.streams (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  code text not null unique default private.new_stream_code() check (code ~ '^[A-Z2-9]{4}-[A-Z2-9]{4}$'),
  created_at timestamptz not null default now(),
  unique (id, school_id)
);
create index on public.streams (school_id, created_at);

create table public.stream_courses (
  stream_id uuid not null,
  school_id uuid not null,
  course_id uuid not null,
  primary key (stream_id, course_id),
  foreign key (stream_id, school_id) references public.streams (id, school_id) on delete cascade,
  foreign key (course_id, school_id) references public.courses (id, school_id) on delete cascade
);
create index on public.stream_courses (course_id);

create table public.stream_members (
  stream_id uuid not null,
  school_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (stream_id, user_id),
  foreign key (stream_id, school_id) references public.streams (id, school_id) on delete cascade,
  foreign key (school_id, user_id) references public.school_memberships (school_id, user_id) on delete cascade
);
create index on public.stream_members (user_id);

-- Разрешённые email потока. accepted_at — приглашение уже применено к аккаунту: повторное сохранение списка
-- студента, которого админ убрал из потока вручную, не вернёт.
create table public.stream_invites (
  stream_id uuid not null,
  school_id uuid not null,
  email text not null check (email = lower(email) and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' and length(email) <= 254),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (stream_id, email),
  foreign key (stream_id, school_id) references public.streams (id, school_id) on delete cascade
);
create index on public.stream_invites (email) where accepted_at is null;

-- Неудачные попытки регистрации по коду: общий счётчик на школу ограничивает перебор кодов и email.
create table public.registration_failures (
  id bigint generated always as identity primary key,
  school_id uuid not null references public.schools (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.registration_failures (school_id, created_at);

alter table public.streams enable row level security;
alter table public.stream_courses enable row level security;
alter table public.stream_members enable row level security;
alter table public.stream_invites enable row level security;
alter table public.registration_failures enable row level security;

create policy streams_select on public.streams for select to authenticated using (private.is_school_admin(school_id));
create policy streams_insert on public.streams for insert to authenticated with check (private.is_school_admin(school_id));
create policy streams_update on public.streams for update to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));
create policy streams_delete on public.streams for delete to authenticated using (private.is_school_admin(school_id));

create policy stream_courses_select on public.stream_courses for select to authenticated using (private.is_school_admin(school_id));
create policy stream_courses_insert on public.stream_courses for insert to authenticated with check (private.is_school_admin(school_id));
create policy stream_courses_delete on public.stream_courses for delete to authenticated using (private.is_school_admin(school_id));

-- Состав потока: добавляют только функции (приглашения), убирает админ вручную.
create policy stream_members_select on public.stream_members for select to authenticated using (private.is_school_admin(school_id));
create policy stream_members_delete on public.stream_members for delete to authenticated using (private.is_school_admin(school_id));

-- Приглашения пишет только save_stream_invites.
create policy stream_invites_select on public.stream_invites for select to authenticated using (private.is_school_admin(school_id));

revoke all on public.streams, public.stream_courses, public.stream_members, public.stream_invites, public.registration_failures
  from anon, authenticated;
grant select on public.streams, public.stream_courses, public.stream_members, public.stream_invites to authenticated;
grant insert (school_id, name), update (name), delete on public.streams to authenticated;
grant insert, delete on public.stream_courses to authenticated;
grant delete on public.stream_members to authenticated;
grant all on public.streams, public.stream_courses, public.stream_members, public.stream_invites, public.registration_failures
  to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ───────────────────────── Приглашения → состав ─────────────────────────

-- Применяет все ещё не принятые приглашения на email аккаунта: добавляет в школу (если ещё не там) и в потоки.
create function private.apply_invites(p_user uuid, p_email text) returns integer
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
    insert into public.school_memberships (school_id, user_id, role) values (invite.school_id, p_user, 'student')
      on conflict do nothing;
    insert into public.stream_members (stream_id, school_id, user_id) values (invite.stream_id, invite.school_id, p_user)
      on conflict do nothing;
    update public.stream_invites set accepted_at = now()
      where stream_id = invite.stream_id and email = lower(p_email);
    applied := applied + 1;
  end loop;
  return applied;
end $$;

-- Для Edge Function (service_role): применить приглашения только что созданного или привязанного аккаунта.
create function public.apply_invites(p_user uuid) returns integer
language sql security definer set search_path = '' as $$
  select private.apply_invites(p.id, p.email) from public.profiles p where p.id = p_user;
$$;

-- Сохраняет список разрешённых email потока целиком. Убранные из списка приглашения удаляются (состав потока
-- не трогаем), новые применяются сразу к уже существующим аккаунтам. Возвращает, сколько аккаунтов добавлено в поток.
create function public.save_stream_invites(p_stream uuid, p_emails text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_emails text[];
  fresh record;
  v_user uuid;
  attached integer := 0;
begin
  select s.school_id into v_school from public.streams s where s.id = p_stream;
  if v_school is null or not private.is_school_admin(v_school) then
    raise exception 'Нет прав администратора' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct lower(btrim(e))), '{}') into v_emails from unnest(p_emails) e where btrim(e) <> '';
  if cardinality(v_emails) > 2000 then raise exception 'Слишком много адресов (максимум 2000)' using errcode = '23514'; end if;
  if exists (select 1 from unnest(v_emails) e where e !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(e) > 254) then
    raise exception 'В списке есть некорректный email' using errcode = '23514';
  end if;

  delete from public.stream_invites where stream_id = p_stream and not (email = any (v_emails));

  for fresh in
    insert into public.stream_invites (stream_id, school_id, email) select p_stream, v_school, e from unnest(v_emails) e
    on conflict do nothing returning email
  loop
    select p.id into v_user from public.profiles p where lower(p.email) = fresh.email;
    if v_user is not null then
      attached := attached + private.apply_invites(v_user, fresh.email);
    end if;
  end loop;
  return attached;
end $$;

-- ───────────────────────── Доступ к курсам: назначения ∪ потоки ─────────────────────────

create or replace function private.can_access_course(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course and (
      private.is_school_admin(c.school_id)
      or (
        c.is_published
        and private.is_school_member(c.school_id)
        and (
          exists (
            select 1 from public.course_enrollments e
            where e.course_id = c.id and e.user_id = (select auth.uid())
          )
          or exists (
            select 1 from public.stream_courses sc
            join public.stream_members sm on sm.stream_id = sc.stream_id
            where sc.course_id = c.id and sm.user_id = (select auth.uid())
          )
        )
      )
    )
  );
$$;

-- Курсы, открытые текущему пользователю в школе (кабинет студента).
create function public.my_course_ids(p_school uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select e.course_id from public.course_enrollments e
  where e.school_id = p_school and e.user_id = (select auth.uid()) and private.is_school_member(p_school)
  union
  select sc.course_id from public.stream_courses sc
  join public.stream_members sm on sm.stream_id = sc.stream_id
  where sm.school_id = p_school and sm.user_id = (select auth.uid()) and private.is_school_member(p_school);
$$;

-- ───────────────────────── Права на функции ─────────────────────────

revoke all on function private.must_change_password(), private.new_stream_code(), private.apply_invites(uuid, text) from public, anon;
grant execute on function private.must_change_password(), private.new_stream_code() to authenticated, service_role;
grant execute on function private.apply_invites(uuid, text) to service_role;

revoke all on function public.apply_invites(uuid) from public, anon, authenticated;
grant execute on function public.apply_invites(uuid) to service_role;
revoke all on function public.save_stream_invites(uuid, text[]) from public, anon;
grant execute on function public.save_stream_invites(uuid, text[]) to authenticated, service_role;
revoke all on function public.my_course_ids(uuid) from public, anon;
grant execute on function public.my_course_ids(uuid) to authenticated, service_role;
