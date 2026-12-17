-- Сертификат об окончании курса. Выдаёт только база: студент прошёл все опубликованные уроки,
-- у курса включён сертификат и указан директор, у школы функции Pro.
alter table public.courses
  add column certificate_enabled boolean not null default false,
  add column certificate_director text not null default '' check (length(certificate_director) <= 120);

-- Имя, название, язык и директор копируются: выданный сертификат не меняется вслед за курсом.
-- Курс или аккаунт могут удалить, а проверка подлинности должна работать и после этого.
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  course_id uuid,
  user_id uuid references auth.users (id) on delete set null,
  student_name text not null,
  course_title text not null,
  language text not null,
  director_name text not null,
  issued_at timestamptz not null default now(),
  unique (course_id, user_id),
  foreign key (course_id, school_id) references public.courses (id, school_id) on delete set null (course_id)
);
create index on public.certificates (school_id, course_id);
create index on public.certificates (user_id);

alter table public.certificates enable row level security;
create policy certificates_select on public.certificates for select to authenticated
  using (user_id = (select auth.uid()) or private.is_school_admin(school_id));
-- Удаление нужно для перевыпуска, например после исправления имени.
create policy certificates_delete on public.certificates for delete to authenticated
  using (private.is_school_admin(school_id));
revoke all on public.certificates from anon, authenticated;
grant select, delete on public.certificates to authenticated;
grant all on public.certificates to service_role;

create function private.issue_certificate(p_course uuid, p_user uuid) returns integer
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
    and (
      exists (select 1 from public.course_enrollments e where e.course_id = c.id and e.user_id = p_user)
      or exists (
        select 1 from public.stream_courses sc
        join public.stream_members sm on sm.stream_id = sc.stream_id
        where sc.course_id = c.id and sm.user_id = p_user
      )
    )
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

-- Сертификат появляется сразу, как только отмечен последний урок.
create function private.certificate_on_progress() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.issue_certificate(md.course_id, new.user_id)
  from public.lessons l join public.modules md on md.id = l.module_id
  where l.id = new.lesson_id;
  return new;
end $$;
create trigger lesson_progress_certificate after insert or update of completed_at on public.lesson_progress
  for each row when (new.completed_at is not null) execute function private.certificate_on_progress();

-- Для тех, кто прошёл курс раньше: админ выдаёт всем готовым, студент — только себе.
create function public.sync_certificates(p_course uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  student record;
  total integer := 0;
begin
  select c.school_id into v_school from public.courses c where c.id = p_course;
  if private.is_school_admin(v_school) then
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

-- Публичная проверка подлинности по номеру из QR-кода: номер случайный, перебрать его нельзя.
create function public.get_certificate(p_id uuid)
returns table (school_slug text, school_name text, has_pro boolean, logo_url text,
  student_name text, course_title text, language text, director_name text, issued_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.slug, s.name, private.has_pro(s.id), case when private.has_pro(s.id) then s.logo_light_url end,
    c.student_name, c.course_title, c.language, c.director_name, c.issued_at
  from public.certificates c join public.schools s on s.id = c.school_id
  where c.id = p_id;
$$;

revoke all on function private.issue_certificate(uuid, uuid), private.certificate_on_progress() from public, anon, authenticated;
revoke all on function public.sync_certificates(uuid), public.get_certificate(uuid) from public, anon;
grant execute on function public.sync_certificates(uuid) to authenticated, service_role;
grant execute on function public.get_certificate(uuid) to anon, authenticated, service_role;
