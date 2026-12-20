-- Состояние доступа к курсу (этап 2): активен, истёк, отозван, нет.
--
-- Источников доступа два: личное назначение (course_enrollments) и поток (stream_members + stream_courses).
-- У каждой строки-источника есть expires_at и revoked_at (миграция 20270108). Состояние курса для студента:
--   active  — есть хотя бы один источник без отзыва и без просрочки: уроки открыты;
--   expired — не отозванные источники есть, но все просрочены: курс, прогресс и результаты видны, уроки закрыты;
--   revoked — остались только отозванные источники: курс скрыт, как будто доступа нет;
--   none    — источников нет.
-- Просрочка вычисляется при проверке (expires_at <= now()), крон не нужен. Админ школы доступ не теряет.
--
-- Две проверки вместо одной:
--   can_view_course   — курс виден (active или expired): страница курса, название, обложка, ссылка продления;
--   can_access_course — уроки открыты (только active): модули, уроки, видео, файлы, упражнения, прогресс.
-- Всё, что раньше держалось на can_access_course, закрывается при просрочке само; список уроков истёкшему
-- студенту отдаёт отдельная функция expired_course_lessons (только названия, прогресс и баллы).

-- ───────────────────────── Состояние ─────────────────────────

create function private.course_access_state(p_course uuid, p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  with src as (
    select e.expires_at, e.revoked_at from public.course_enrollments e
    where e.course_id = p_course and e.user_id = p_user
    union all
    select sm.expires_at, sm.revoked_at from public.stream_courses sc
    join public.stream_members sm on sm.stream_id = sc.stream_id
    where sc.course_id = p_course and sm.user_id = p_user
  )
  select case
    when exists (select 1 from src where revoked_at is null and (expires_at is null or expires_at > now())) then 'active'
    when exists (select 1 from src where revoked_at is null) then 'expired'
    when exists (select 1 from src) then 'revoked'
    else 'none'
  end;
$$;

-- Админ школы, либо: активный участник + курс опубликован + доступ активен.
create or replace function private.can_access_course(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course and (
      private.is_school_admin(c.school_id)
      or (
        c.is_published
        and private.is_school_member(c.school_id)
        and private.course_access_state(c.id, (select auth.uid())) = 'active'
      )
    )
  );
$$;

-- Курс виден: доступ активен или истёк. Отозванный и не назначенный курс скрыт.
create function private.can_view_course(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course and (
      private.is_school_admin(c.school_id)
      or (
        c.is_published
        and private.is_school_member(c.school_id)
        and private.course_access_state(c.id, (select auth.uid())) in ('active', 'expired')
      )
    )
  );
$$;

-- Строку курса (название, обложка, ссылка продления) читает и студент с истёкшим сроком.
-- Модули и уроки по-прежнему идут через can_access_course и ему закрыты.
drop policy courses_select on public.courses;
create policy courses_select on public.courses for select to authenticated
  using (private.is_school_admin(school_id) or private.can_view_course(id));

-- ───────────────────────── Кабинет студента ─────────────────────────

-- Курсы студента в школе с состоянием: active или expired. Отозванные не отдаются.
create function public.my_courses(p_school uuid) returns table (course_id uuid, state text)
language sql stable security definer set search_path = '' as $$
  select s.course_id, s.state
  from (
    select c.id as course_id, private.course_access_state(c.id, (select auth.uid())) as state
    from public.courses c
    where c.school_id = p_school and private.is_school_member(p_school)
      and (
        exists (select 1 from public.course_enrollments e where e.course_id = c.id and e.user_id = (select auth.uid()))
        or exists (
          select 1 from public.stream_courses sc join public.stream_members sm on sm.stream_id = sc.stream_id
          where sc.course_id = c.id and sm.user_id = (select auth.uid())
        )
      )
  ) s
  where s.state in ('active', 'expired');
$$;

-- Курсы с открытыми уроками. Прежний смысл сохранён: истёкшие сюда не попадают (см. my_courses).
create or replace function public.my_course_ids(p_school uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.course_id from public.my_courses(p_school) c where c.state = 'active';
$$;

-- Состояние одного курса для страницы курса. Админу всегда active; чужой или скрытый курс — none.
create function public.my_course_state(p_course uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when private.is_school_admin(c.school_id) then 'active'
      when c.is_published and private.is_school_member(c.school_id) then private.course_access_state(c.id, (select auth.uid()))
      else 'none'
    end
    from public.courses c where c.id = p_course
  ), 'none');
$$;

-- Список уроков курса для студента с истёкшим сроком: только названия, прохождение и баллы за упражнения.
-- Содержимое уроков (текст, видео, файлы, задания) не отдаётся. Активному студенту и админу — пусто:
-- у них есть обычные запросы.
create function public.expired_course_lessons(p_course uuid)
returns table (lesson_id uuid, module_id uuid, module_title text, module_sort_order integer,
  title text, sort_order integer, cover_url text, completed boolean, score integer, max_score integer)
language sql stable security definer set search_path = '' as $$
  select l.id, m.id, m.title, m.sort_order, l.title, l.sort_order, l.cover_url,
    exists (
      select 1 from public.lesson_progress p
      where p.lesson_id = l.id and p.user_id = (select auth.uid()) and p.completed_at is not null
    ),
    (select sum(s.score)::integer from public.exercise_submissions s join public.exercises e on e.id = s.exercise_id
      where e.lesson_id = l.id and s.user_id = (select auth.uid()) and s.score is not null),
    (select sum(s.max_score)::integer from public.exercise_submissions s join public.exercises e on e.id = s.exercise_id
      where e.lesson_id = l.id and s.user_id = (select auth.uid()) and s.score is not null)
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where m.course_id = p_course
    and l.is_published
    and private.can_view_course(p_course)
    and not private.can_access_course(p_course);
$$;

-- ───────────────────────── Сертификат и договор ─────────────────────────

-- Те же функции, что были, но «есть доступ» теперь считает course_access_state.
-- Сертификат выдаётся и при истёкшем сроке, если курс пройден полностью; при отзыве — нет.

create or replace function private.issue_certificate(p_course uuid, p_user uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  issued integer;
begin
  insert into public.certificates (school_id, course_id, user_id, student_name, course_title, language, director_name)
  select c.school_id, c.id, m.user_id, btrim(m.full_name), c.title, c.language, btrim(c.certificate_director)
  from public.courses c
  join public.school_memberships m
    on m.school_id = c.school_id and m.user_id = p_user and m.role = 'student' and m.is_active
  where c.id = p_course
    and c.is_published
    and c.certificate_enabled
    and btrim(c.certificate_director) <> ''
    and btrim(m.full_name) <> ''
    and private.has_pro(c.school_id)
    and private.course_access_state(c.id, p_user) in ('active', 'expired')
    and exists (
      select 1 from public.lessons l join public.modules md on md.id = l.module_id
      where md.course_id = c.id and l.is_published
    )
    -- Урок с датой в будущем пройти нельзя, поэтому до его открытия сертификат не выдаётся.
    and not exists (
      select 1 from public.lessons l join public.modules md on md.id = l.module_id
      where md.course_id = c.id and l.is_published and not exists (
        select 1 from public.lesson_progress p
        where p.lesson_id = l.id and p.user_id = p_user and p.completed_at is not null
      )
    )
  on conflict (course_id, user_id) do nothing;
  get diagnostics issued = row_count;
  return issued;
end $$;

-- «Только новые»: освобождаются те, у кого доступ уже есть или был, но не отозван.
create or replace function public.save_agreement(p_course uuid, p_enabled boolean, p_body text, p_scope text default 'new')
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
      where m.school_id = v_school and m.role = 'student'
        and private.course_access_state(p_course, m.user_id) in ('active', 'expired');
    end if;
  end if;

  update public.courses set agreement_enabled = p_enabled where id = p_course;
end $$;

-- ───────────────────────── Права на функции ─────────────────────────

revoke all on function private.course_access_state(uuid, uuid), private.can_view_course(uuid) from public, anon;
grant execute on function private.course_access_state(uuid, uuid), private.can_view_course(uuid) to authenticated, service_role;
revoke all on function public.my_courses(uuid), public.my_course_state(uuid), public.expired_course_lessons(uuid) from public, anon;
grant execute on function public.my_courses(uuid), public.my_course_state(uuid), public.expired_course_lessons(uuid) to authenticated, service_role;
