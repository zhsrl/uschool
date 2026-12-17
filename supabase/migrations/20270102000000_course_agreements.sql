-- Договор курса (публичная оферта). Пока студент не принял договор, уроки курса ему закрыты.
--   1) agreement_versions: тексты договора. Опубликованный текст не меняется, правка — новая версия.
--   2) agreement_acceptances: кто, когда и что принял, с копией готового текста. Не меняется и не удаляется админом.
--   3) agreement_exemptions: кто уже учился, когда договор включили «только для новых».
-- Пишут только функции ниже. Без функций Pro договор не требуется.

alter table public.courses add column agreement_enabled boolean not null default false;

create table public.agreement_versions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  course_id uuid not null,
  version integer not null,
  body text not null check (length(body) between 1 and 50000),
  created_at timestamptz not null default now(),
  unique (course_id, version),
  foreign key (course_id, school_id) references public.courses (id, school_id) on delete cascade
);

-- Название курса и текст копируются: договор остаётся и после удаления курса или аккаунта.
create table public.agreement_acceptances (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  course_id uuid,
  user_id uuid references auth.users (id) on delete set null,
  version integer not null,
  student_name text not null,
  course_title text not null,
  body text not null,
  accepted_at timestamptz not null default now(),
  unique (course_id, user_id),
  foreign key (course_id, school_id) references public.courses (id, school_id) on delete set null (course_id)
);
create index on public.agreement_acceptances (school_id, course_id);
create index on public.agreement_acceptances (user_id);

create table public.agreement_exemptions (
  school_id uuid not null,
  course_id uuid not null,
  user_id uuid not null,
  primary key (course_id, user_id),
  foreign key (course_id, school_id) references public.courses (id, school_id) on delete cascade,
  foreign key (school_id, user_id) references public.school_memberships (school_id, user_id) on delete cascade
);

alter table public.agreement_versions enable row level security;
alter table public.agreement_acceptances enable row level security;
alter table public.agreement_exemptions enable row level security;

create policy agreement_versions_select on public.agreement_versions for select to authenticated
  using (private.is_school_admin(school_id));
create policy agreement_acceptances_select on public.agreement_acceptances for select to authenticated
  using (user_id = (select auth.uid()) or private.is_school_admin(school_id));
create policy agreement_exemptions_select on public.agreement_exemptions for select to authenticated
  using (private.is_school_admin(school_id));

revoke all on public.agreement_versions, public.agreement_acceptances, public.agreement_exemptions from anon, authenticated;
grant select on public.agreement_versions, public.agreement_acceptances, public.agreement_exemptions to authenticated;
grant all on public.agreement_versions, public.agreement_acceptances, public.agreement_exemptions to service_role;

-- Должен ли текущий пользователь принять договор курса. Админа функции доступа пропускают раньше.
create function private.agreement_pending(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course
      and c.agreement_enabled
      and private.has_pro(c.school_id)
      and exists (select 1 from public.agreement_versions v where v.course_id = c.id)
      and not exists (
        select 1 from public.agreement_acceptances a where a.course_id = c.id and a.user_id = (select auth.uid())
      )
      and not exists (
        select 1 from public.agreement_exemptions e where e.course_id = c.id and e.user_id = (select auth.uid())
      )
  );
$$;

-- Через эту функцию проходят уроки, а за ними видео, файлы, упражнения и отметки прохождения.
-- Сам курс и названия модулей остаются видны: договор принимают на странице курса.
create or replace function private.can_access_module(p_module uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.modules m
    where m.id = p_module
      and private.can_access_course(m.course_id)
      and (private.is_school_admin(m.school_id) or not private.agreement_pending(m.course_id))
  );
$$;

-- Настройка договора на вкладке курса. p_scope учитывается только при включении:
-- 'new' — кто уже имеет доступ, не подписывает; 'all' — подписывают все.
create function public.save_agreement(p_course uuid, p_enabled boolean, p_body text, p_scope text default 'new')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_was boolean;
  v_body text := btrim(replace(coalesce(p_body, ''), e'\r\n', e'\n'), e' \n\t');
  v_last record;
begin
  select c.school_id, c.agreement_enabled into v_school, v_was from public.courses c where c.id = p_course for update;
  if v_school is null or not private.is_school_admin(v_school) then
    raise exception 'Нет прав администратора' using errcode = '42501';
  end if;
  if p_scope not in ('new', 'all') then raise exception 'Неизвестный вариант' using errcode = '23514'; end if;
  if p_enabled and not private.has_pro(v_school) then
    raise exception 'Договор курса доступен в тарифе Pro.' using errcode = 'US001';
  end if;
  if p_enabled and v_body = '' then raise exception 'Нет текста договора' using errcode = '23514'; end if;

  if v_body <> '' then
    select v.version, v.body into v_last from public.agreement_versions v
    where v.course_id = p_course order by v.version desc limit 1;
    if v_last.body is distinct from v_body then
      insert into public.agreement_versions (school_id, course_id, version, body)
      values (v_school, p_course, coalesce(v_last.version, 0) + 1, v_body);
    end if;
  end if;

  if p_enabled and not v_was then
    delete from public.agreement_exemptions where course_id = p_course;
    if p_scope = 'new' then
      insert into public.agreement_exemptions (school_id, course_id, user_id)
      select v_school, p_course, m.user_id from public.school_memberships m
      where m.school_id = v_school and m.role = 'student' and (
        exists (select 1 from public.course_enrollments e where e.course_id = p_course and e.user_id = m.user_id)
        or exists (
          select 1 from public.stream_courses sc join public.stream_members sm on sm.stream_id = sc.stream_id
          where sc.course_id = p_course and sm.user_id = m.user_id
        )
      );
    end if;
  end if;

  update public.courses set agreement_enabled = p_enabled where id = p_course;
end $$;

-- Договор, который текущий студент ещё должен принять. Пусто — принимать нечего.
-- Подстановки заполняет приложение для предпросмотра, окончательный текст — accept_agreement.
create function public.pending_agreement(p_course uuid)
returns table (version_id uuid, body text, school_name text, course_title text)
language sql stable security definer set search_path = '' as $$
  select v.id, v.body, s.name, c.title
  from public.courses c
  join public.schools s on s.id = c.school_id
  join public.agreement_versions v on v.course_id = c.id
  where c.id = p_course
    and private.can_access_course(c.id)
    and not private.is_school_admin(c.school_id)
    and private.agreement_pending(c.id)
  order by v.version desc
  limit 1;
$$;

create function public.accept_agreement(p_course uuid, p_version uuid, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_current record;
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_id uuid;
begin
  select * into v_current from public.pending_agreement(p_course);
  if v_current.version_id is null then raise exception 'Договор не требует принятия' using errcode = '42501'; end if;
  if v_current.version_id <> p_version then
    raise exception 'Текст договора изменился. Обновите страницу и прочитайте его ещё раз.' using errcode = 'US002';
  end if;
  if length(v_name) not between 3 and 120 then
    raise exception 'Укажите фамилию и имя' using errcode = 'US002';
  end if;

  insert into public.agreement_acceptances (school_id, course_id, user_id, version, student_name, course_title, body)
  select c.school_id, c.id, (select auth.uid()), v.version, v_name, c.title,
    -- {ФИО} заменяется последним, чтобы подстановки внутри введённого имени не срабатывали.
    replace(replace(replace(replace(v.body,
      '{школа}', v_current.school_name),
      '{курс}', c.title),
      '{дата}', to_char(now() at time zone 'Asia/Almaty', 'DD.MM.YYYY')),
      '{ФИО}', v_name)
  from public.courses c join public.agreement_versions v on v.course_id = c.id
  where c.id = p_course and v.id = p_version
  returning id into v_id;
  return v_id;
end $$;

revoke all on function private.agreement_pending(uuid) from public, anon, authenticated;
revoke all on function public.save_agreement(uuid, boolean, text, text), public.pending_agreement(uuid),
  public.accept_agreement(uuid, uuid, text) from public, anon;
grant execute on function public.save_agreement(uuid, boolean, text, text), public.pending_agreement(uuid),
  public.accept_agreement(uuid, uuid, text) to authenticated, service_role;
