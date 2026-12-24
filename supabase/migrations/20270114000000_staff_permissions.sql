-- «Команда»: права сотрудников (role = 'staff').
--   content  — «Курсы»: курсы, модули, уроки, материалы, видео, упражнения, сертификат, договор, проверка работ;
--   students — «Студенты» и «Потоки»: добавление, правка и удаление студентов, потоки, прогресс, входы, проверка работ;
--   access   — «Доступ»: выдача, продление и отзыв доступа, журнал.
-- Админ может всё. Команду, настройки школы, начальный пароль, тариф, API-ключи и ключи Kinescope видит только он:
-- их политики по-прежнему проверяют is_school_admin, поэтому всё не открытое здесь сотрудникам закрыто.
--
-- Любой сотрудник читает список студентов и их доступы: без имён не работает ни один из трёх разделов.
-- Других сотрудников и админов сотрудник не видит.

alter table public.school_memberships
  add column permissions text[] not null default '{}'
    check (permissions <@ array['content', 'students', 'access']),
  add constraint school_memberships_staff_permissions
    check ((role = 'staff') = (cardinality(permissions) > 0));

-- ───────────────────────── Проверки прав ─────────────────────────

-- Как раньше, но админ с несменённым временным паролем прав не имеет (раньше это проверял только интерфейс).
create or replace function private.is_school_admin(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = (select auth.uid()) and m.is_active and m.role = 'admin'
  ) and not private.must_change_password() and not public.is_school_blocked(p_school);
$$;

-- Админ или сотрудник с правом p_permission.
create function private.has_permission(p_school uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = (select auth.uid()) and m.is_active
      and (m.role = 'admin' or (m.role = 'staff' and p_permission = any (m.permissions)))
  ) and not private.must_change_password() and not public.is_school_blocked(p_school);
$$;

-- Админ или любой сотрудник.
create function private.is_school_staff(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = (select auth.uid()) and m.is_active and m.role in ('admin', 'staff')
  ) and not private.must_change_password() and not public.is_school_blocked(p_school);
$$;

-- Для Edge Functions: то же самое от имени вызывающего.
create function public.has_permission(p_school uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_permission(p_school, p_permission);
$$;

-- ───────────────────────── Доступ к урокам ─────────────────────────

-- Вместо «админ школы» — право «Курсы».

create or replace function private.can_access_course(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course and (
      private.has_permission(c.school_id, 'content')
      or (
        c.is_published
        and private.is_school_member(c.school_id)
        and private.course_access_state(c.id, (select auth.uid())) = 'active'
      )
    )
  );
$$;

create or replace function private.can_view_course(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course and (
      private.has_permission(c.school_id, 'content')
      or (
        c.is_published
        and private.is_school_member(c.school_id)
        and private.course_access_state(c.id, (select auth.uid())) in ('active', 'expired')
      )
    )
  );
$$;

create or replace function private.can_access_module(p_module uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.modules m
    where m.id = p_module
      and private.can_access_course(m.course_id)
      and (private.has_permission(m.school_id, 'content') or not private.agreement_pending(m.course_id))
  );
$$;

create or replace function private.can_access_lesson(p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    where l.id = p_lesson and (
      private.has_permission(l.school_id, 'content')
      or (
        private.can_access_module(l.module_id)
        and l.is_published
        and (l.available_from is null or l.available_from <= now())
      )
    )
  );
$$;

create or replace function public.my_course_state(p_course uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when private.has_permission(c.school_id, 'content') then 'active'
      when c.is_published and private.is_school_member(c.school_id) then private.course_access_state(c.id, (select auth.uid()))
      else 'none'
    end
    from public.courses c where c.id = p_course
  ), 'none');
$$;

create or replace function public.pending_agreement(p_course uuid)
returns table (version_id uuid, body text, school_name text, course_title text)
language sql stable security definer set search_path = '' as $$
  select v.id, v.body, s.name, c.title
  from public.courses c
  join public.schools s on s.id = c.school_id
  join public.agreement_versions v on v.course_id = c.id
  where c.id = p_course
    and private.can_access_course(c.id)
    and not private.has_permission(c.school_id, 'content')
    and private.agreement_pending(c.id)
  order by v.version desc
  limit 1;
$$;

-- Storage: путь {школа}/{раздел}/…. Методисту открыты обложки (courses, lessons) и файлы уроков ({id урока}),
-- но не логотипы и баннер школы.
create or replace function private.is_admin_of_path(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then private.is_school_admin(split_part(p_name, '/', 1)::uuid)
        or (
          split_part(p_name, '/', 2) ~ '^(courses|lessons|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'
          and private.has_permission(split_part(p_name, '/', 1)::uuid, 'content')
        )
    else false
  end;
$$;

-- ───────────────────────── Политики: команда и студенты ─────────────────────────

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.school_memberships m
      where m.user_id = profiles.id
        and (private.is_school_admin(m.school_id) or (m.role = 'student' and private.is_school_staff(m.school_id)))
    )
  );

drop policy if exists memberships_select on public.school_memberships;
create policy memberships_select on public.school_memberships for select to authenticated
  using (user_id = (select auth.uid()) or private.is_school_admin(school_id) or (role = 'student' and private.is_school_staff(school_id)));

drop policy if exists memberships_update on public.school_memberships;
create policy memberships_update on public.school_memberships for update to authenticated
  using (private.has_permission(school_id, 'students') and role = 'student')
  with check (private.has_permission(school_id, 'students') and role = 'student');

drop policy if exists memberships_delete on public.school_memberships;
create policy memberships_delete on public.school_memberships for delete to authenticated
  using (private.has_permission(school_id, 'students') and role = 'student');

drop policy if exists enrollments_select on public.course_enrollments;
create policy enrollments_select on public.course_enrollments for select to authenticated
  using (user_id = (select auth.uid()) or private.is_school_staff(school_id));

drop policy if exists lesson_progress_select on public.lesson_progress;
create policy lesson_progress_select on public.lesson_progress for select to authenticated
  using (user_id = (select auth.uid()) or private.is_school_staff(school_id));

drop policy if exists login_events_select on public.login_events;
create policy login_events_select on public.login_events for select to authenticated
  using (private.has_permission(school_id, 'students'));

drop policy if exists access_events_select on public.access_events;
create policy access_events_select on public.access_events for select to authenticated
  using (private.has_permission(school_id, 'access'));

drop policy if exists streams_select on public.streams;
create policy streams_select on public.streams for select to authenticated
  using (private.is_school_staff(school_id));

drop policy if exists streams_insert on public.streams;
create policy streams_insert on public.streams for insert to authenticated
  with check (private.has_permission(school_id, 'students'));

drop policy if exists streams_update on public.streams;
create policy streams_update on public.streams for update to authenticated
  using (private.has_permission(school_id, 'students'))
  with check (private.has_permission(school_id, 'students'));

drop policy if exists streams_delete on public.streams;
create policy streams_delete on public.streams for delete to authenticated
  using (private.has_permission(school_id, 'students'));

drop policy if exists stream_courses_select on public.stream_courses;
create policy stream_courses_select on public.stream_courses for select to authenticated
  using (private.is_school_staff(school_id));

drop policy if exists stream_courses_insert on public.stream_courses;
create policy stream_courses_insert on public.stream_courses for insert to authenticated
  with check (private.has_permission(school_id, 'students'));

drop policy if exists stream_courses_delete on public.stream_courses;
create policy stream_courses_delete on public.stream_courses for delete to authenticated
  using (private.has_permission(school_id, 'students'));

drop policy if exists stream_members_select on public.stream_members;
create policy stream_members_select on public.stream_members for select to authenticated
  using (private.is_school_staff(school_id));

drop policy if exists stream_members_delete on public.stream_members;
create policy stream_members_delete on public.stream_members for delete to authenticated
  using (private.has_permission(school_id, 'students'));

drop policy if exists stream_invites_select on public.stream_invites;
create policy stream_invites_select on public.stream_invites for select to authenticated
  using (private.has_permission(school_id, 'students'));

-- ───────────────────────── Политики: курсы и работы ─────────────────────────

-- Названия курсов нужны всем трём разделам; уроки, видео и файлы — только «Курсам».

drop policy if exists courses_select on public.courses;
create policy courses_select on public.courses for select to authenticated
  using (private.is_school_staff(school_id) or private.can_view_course(id));

drop policy if exists courses_insert on public.courses;
create policy courses_insert on public.courses for insert to authenticated
  with check (private.has_permission(school_id, 'content'));

drop policy if exists courses_update on public.courses;
create policy courses_update on public.courses for update to authenticated
  using (private.has_permission(school_id, 'content'))
  with check (private.has_permission(school_id, 'content'));

drop policy if exists courses_delete on public.courses;
create policy courses_delete on public.courses for delete to authenticated
  using (private.has_permission(school_id, 'content'));

drop policy if exists modules_write on public.modules;
create policy modules_write on public.modules for all to authenticated
  using (private.has_permission(school_id, 'content'))
  with check (private.has_permission(school_id, 'content'));

drop policy if exists lessons_select on public.lessons;
create policy lessons_select on public.lessons for select to authenticated
  using (
    private.has_permission(school_id, 'content')
    or (
      private.can_access_module(module_id)
      and is_published
      and (available_from is null or available_from <= now())
    )
  );

drop policy if exists lessons_write on public.lessons;
create policy lessons_write on public.lessons for all to authenticated
  using (private.has_permission(school_id, 'content'))
  with check (private.has_permission(school_id, 'content'));

drop policy if exists lesson_videos_admin on public.lesson_videos;
create policy lesson_videos_admin on public.lesson_videos for all to authenticated
  using (private.has_permission(school_id, 'content'))
  with check (private.has_permission(school_id, 'content'));

drop policy if exists attachments_write on public.lesson_attachments;
create policy attachments_write on public.lesson_attachments for all to authenticated
  using (private.has_permission(school_id, 'content'))
  with check (private.has_permission(school_id, 'content'));

-- Куратор проверяет работы: упражнения и ответы к ним он читает, но не меняет.

drop policy if exists exercises_select on public.exercises;
create policy exercises_select on public.exercises for select to authenticated
  using (private.has_permission(school_id, 'content') or private.has_permission(school_id, 'students') or private.can_access_lesson(lesson_id));

drop policy if exists exercises_write on public.exercises;
create policy exercises_write on public.exercises for all to authenticated
  using (private.has_permission(school_id, 'content'))
  with check (private.has_permission(school_id, 'content'));

drop policy if exists exercise_contents_admin on public.exercise_contents;
create policy exercise_contents_admin on public.exercise_contents for all to authenticated
  using (private.has_permission(school_id, 'content'))
  with check (private.has_permission(school_id, 'content'));

drop policy if exists exercise_contents_review on public.exercise_contents;
create policy exercise_contents_review on public.exercise_contents for select to authenticated
  using (private.has_permission(school_id, 'students'));

drop policy if exists exercise_submissions_select on public.exercise_submissions;
create policy exercise_submissions_select on public.exercise_submissions for select to authenticated
  using (private.has_permission(school_id, 'content') or private.has_permission(school_id, 'students'));

drop policy if exists exercise_submissions_delete on public.exercise_submissions;
create policy exercise_submissions_delete on public.exercise_submissions for delete to authenticated
  using (private.has_permission(school_id, 'content') or private.has_permission(school_id, 'students'));

drop policy if exists certificates_select on public.certificates;
create policy certificates_select on public.certificates for select to authenticated
  using (user_id = (select auth.uid()) or private.has_permission(school_id, 'content'));

drop policy if exists certificates_delete on public.certificates;
create policy certificates_delete on public.certificates for delete to authenticated
  using (private.has_permission(school_id, 'content'));

drop policy if exists agreement_versions_select on public.agreement_versions;
create policy agreement_versions_select on public.agreement_versions for select to authenticated
  using (private.has_permission(school_id, 'content'));

drop policy if exists agreement_acceptances_select on public.agreement_acceptances;
create policy agreement_acceptances_select on public.agreement_acceptances for select to authenticated
  using (user_id = (select auth.uid()) or private.has_permission(school_id, 'content'));

drop policy if exists agreement_exemptions_select on public.agreement_exemptions;
create policy agreement_exemptions_select on public.agreement_exemptions for select to authenticated
  using (private.has_permission(school_id, 'content'));

-- ───────────────────────── Функции разделов ─────────────────────────

create or replace function public.save_agreement(p_course uuid, p_enabled boolean, p_body text, p_scope text default 'new')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_was boolean;
  v_body text := btrim(replace(coalesce(p_body, ''), e'\r\n', e'\n'), e' \n\t');
  v_last record;
begin
  select c.school_id, c.agreement_enabled into v_school, v_was from public.courses c where c.id = p_course for update;
  if v_school is null or not private.has_permission(v_school, 'content') then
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
      where m.school_id = v_school and m.role = 'student'
        and private.course_access_state(p_course, m.user_id) in ('active', 'expired');
    end if;
  end if;

  update public.courses set agreement_enabled = p_enabled where id = p_course;
end $$;

create or replace function public.sync_certificates(p_course uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  student record;
  total integer := 0;
begin
  select c.school_id into v_school from public.courses c where c.id = p_course;
  if private.has_permission(v_school, 'content') then
    for student in
      select m.user_id from public.school_memberships m where m.school_id = v_school and m.role = 'student'
    loop
      total := total + private.issue_certificate(p_course, student.user_id);
    end loop;
  elsif private.is_school_member(v_school) then
    total := private.issue_certificate(p_course, (select auth.uid()));
  end if;
  return total;
end $$;

create or replace function public.grade_essay(p_exercise uuid, p_user uuid, p_score integer, p_comment text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_score is null or p_score < 0 or p_score > 10 or length(p_comment) > 4000 then
    return false;
  end if;
  update public.exercise_submissions s set
    score = p_score,
    review = jsonb_set(s.review, '{0,comment}', coalesce(to_jsonb(nullif(btrim(p_comment, E' \n\r\t'), '')), 'null'))
  from public.exercises e
  where s.exercise_id = p_exercise and s.user_id = p_user and e.id = s.exercise_id and e.type = 'essay'
    and (private.has_permission(s.school_id, 'content') or private.has_permission(s.school_id, 'students'));
  return found;
end $$;

create or replace function public.grant_access(p_user uuid, p_course uuid default null, p_stream uuid default null,
  p_expires_at timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := private.access_target_school(p_course, p_stream);
  v_found boolean;
  v_expires timestamptz;
  v_revoked timestamptz;
begin
  if v_school is null or not private.has_permission(v_school, 'access') then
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

create or replace function public.extend_access(p_user uuid, p_course uuid default null, p_stream uuid default null,
  p_add interval default null, p_until timestamptz default null) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := private.access_target_school(p_course, p_stream);
  v_found boolean;
  v_expires timestamptz;
  v_revoked timestamptz;
  v_new timestamptz;
begin
  if v_school is null or not private.has_permission(v_school, 'access') then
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

create or replace function public.revoke_access(p_user uuid, p_course uuid default null, p_stream uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := private.access_target_school(p_course, p_stream);
  v_found boolean;
  v_expires timestamptz;
  v_revoked timestamptz;
begin
  if v_school is null or not private.has_permission(v_school, 'access') then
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

create or replace function public.save_stream_invites(p_stream uuid, p_emails text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_emails text[];
  fresh record;
  v_user uuid;
  attached integer := 0;
begin
  select s.school_id into v_school from public.streams s where s.id = p_stream;
  if v_school is null or not private.has_permission(v_school, 'students') then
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

-- Расход лимитов читает любой сотрудник: по нему интерфейс знает про Pro и свободные места.
create or replace function public.school_usage(p_school uuid)
returns table (plan text, period text, paid_until timestamptz, is_trial boolean, state text, has_pro boolean,
  students bigint, student_limit integer, courses bigint, course_limit integer)
language sql stable security definer set search_path = '' as $$
  select p.plan, p.period, p.paid_until, p.is_trial, private.plan_state(p_school), private.has_pro(p_school),
    (select count(*) from public.school_memberships m where m.school_id = p_school and m.role = 'student' and m.is_active),
    case when p.plan = 'lite' then 100 end,
    (select count(*) from public.courses c where c.school_id = p_school),
    case when p.plan = 'lite' then 3 end
  from public.school_plans p
  where p.school_id = p_school and private.is_school_staff(p_school);
$$;

-- Сотрудник и админ в состав потока не попадают: участие в школе у человека одно.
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
    if exists (
      select 1 from public.school_memberships m where m.school_id = invite.school_id and m.user_id = p_user and m.role <> 'student'
    ) then
      continue;
    end if;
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

-- Прогресс студентов показывается по названиям уроков. Строки уроков куратору не открываем: по ним lesson-media
-- выдаёт ссылку на видео.
create function public.lesson_outline(p_school uuid)
returns table (lesson_id uuid, module_id uuid, course_id uuid, module_title text, module_sort_order integer,
  title text, sort_order integer, is_published boolean, available_from timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, m.id, m.course_id, m.title, m.sort_order, l.title, l.sort_order, l.is_published, l.available_from
  from public.lessons l join public.modules m on m.id = l.module_id
  where l.school_id = p_school
    and (private.has_permission(p_school, 'students') or private.has_permission(p_school, 'content'))
  order by m.sort_order, l.sort_order;
$$;

-- ───────────────────────── Команда ─────────────────────────
-- Добавляет сотрудника Edge Function manage-team (нужен аккаунт). Правят и удаляют только эти функции.

-- Вызывающий — админ, цель — другой админ или сотрудник этой школы. Себя менять нельзя, поэтому в школе всегда
-- остаётся хотя бы один админ; строки админов блокируются, чтобы двое не сняли друг друга одновременно.
create function private.require_team_member(p_school uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.school_memberships m where m.school_id = p_school and m.role = 'admin' for update;
  if not private.is_school_admin(p_school) then
    raise exception 'Нет прав администратора' using errcode = '42501';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'Свою роль и доступ изменить нельзя' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = p_user and m.role in ('admin', 'staff')
  ) then
    raise exception 'Сотрудник не найден в школе' using errcode = '23514';
  end if;
end $$;

create function public.set_staff(p_school uuid, p_user uuid, p_role public.member_role, p_permissions text[], p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_permissions text[];
begin
  perform private.require_team_member(p_school, p_user);
  if p_role is null or p_role not in ('admin', 'staff') then
    raise exception 'Неизвестная роль' using errcode = '23514';
  end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_permissions
  from unnest(case when p_role = 'staff' then p_permissions end) x;
  if p_role = 'staff' and cardinality(v_permissions) = 0 then
    raise exception 'Выберите хотя бы один раздел' using errcode = '23514';
  end if;
  update public.school_memberships
  set role = p_role, permissions = v_permissions, full_name = left(btrim(coalesce(p_name, '')), 120)
  where school_id = p_school and user_id = p_user;
end $$;

create function public.set_staff_active(p_school uuid, p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_team_member(p_school, p_user);
  update public.school_memberships set is_active = p_active where school_id = p_school and user_id = p_user;
end $$;

create function public.remove_staff(p_school uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_team_member(p_school, p_user);
  delete from public.school_memberships where school_id = p_school and user_id = p_user;
end $$;

-- ───────────────────────── Права на функции ─────────────────────────

revoke all on function private.has_permission(uuid, text), private.is_school_staff(uuid) from public, anon;
grant execute on function private.has_permission(uuid, text), private.is_school_staff(uuid) to authenticated, service_role;
revoke all on function private.require_team_member(uuid, uuid) from public, anon, authenticated;
revoke all on function public.has_permission(uuid, text), public.lesson_outline(uuid),
  public.set_staff(uuid, uuid, public.member_role, text[], text), public.set_staff_active(uuid, uuid, boolean),
  public.remove_staff(uuid, uuid) from public, anon;
grant execute on function public.has_permission(uuid, text), public.lesson_outline(uuid),
  public.set_staff(uuid, uuid, public.member_role, text[], text), public.set_staff_active(uuid, uuid, boolean),
  public.remove_staff(uuid, uuid) to authenticated, service_role;
