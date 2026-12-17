-- uschool: мультитенантная LMS. Изоляция школ держится на трёх вещах:
--   1) school_id на каждой таблице контента и составные внешние ключи (строки разных школ не связать);
--   2) RLS на каждой таблице;
--   3) источники видео и приватные файлы недоступны студенту напрямую, только через Edge Function.

create schema if not exists private;

create type public.member_role as enum ('admin', 'student');
create type public.video_type as enum ('url', 'upload');
create type public.video_provider as enum ('youtube', 'storage', 'external');

-- ───────────────────────── Таблицы ─────────────────────────

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$')
    check (slug not in ('api', 'auth', 'admin', 'login', 'logout', 'static', 'public', 'assets', 'app', 'www')),
  name text not null check (length(name) between 1 and 120),
  description text not null default '',
  promo_image_url text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null
);

create table public.school_memberships (
  school_id uuid not null references public.schools (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'student',
  full_name text not null default '',
  phone text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (school_id, user_id)
);
create index on public.school_memberships (user_id);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  title text not null check (length(title) between 1 and 160),
  cover_url text,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, school_id)
);
create index on public.courses (school_id, sort_order);

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  course_id uuid not null,
  title text not null check (length(title) between 1 and 160),
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (course_id, school_id) references public.courses (id, school_id) on delete cascade
);
create index on public.modules (course_id, sort_order);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  module_id uuid not null,
  title text not null check (length(title) between 1 and 160),
  description text not null default '',
  cover_url text,
  assignment text not null default '',
  video_type public.video_type,
  video_provider public.video_provider,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (module_id, school_id) references public.modules (id, school_id) on delete cascade,
  check (
    (video_type is null and video_provider is null)
    or (video_type = 'upload' and video_provider = 'storage')
    or (video_type = 'url' and video_provider in ('youtube', 'external'))
  )
);
create index on public.lessons (module_id, sort_order);

-- Источник видео вынесен из lessons: студент читает урок, но не может прочитать ссылку/ID через API.
create table public.lesson_videos (
  lesson_id uuid primary key,
  school_id uuid not null,
  video_url text,
  video_storage_path text,
  foreign key (lesson_id, school_id) references public.lessons (id, school_id) on delete cascade,
  check (num_nonnulls(video_url, video_storage_path) = 1),
  check (video_url is null or video_url ~ '^https://'),
  check (video_storage_path is null or video_storage_path like school_id::text || '/' || lesson_id::text || '/%')
);

create table public.lesson_attachments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  lesson_id uuid not null,
  name text not null check (length(name) between 1 and 255),
  storage_path text not null unique,
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now(),
  foreign key (lesson_id, school_id) references public.lessons (id, school_id) on delete cascade,
  -- путь обязан лежать в папке своей школы и урока: чужой файл к своему уроку не привязать
  check (storage_path like school_id::text || '/' || lesson_id::text || '/%')
);
create index on public.lesson_attachments (lesson_id);

create table public.course_enrollments (
  school_id uuid not null,
  course_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (course_id, user_id),
  foreign key (course_id, school_id) references public.courses (id, school_id) on delete cascade,
  foreign key (school_id, user_id) references public.school_memberships (school_id, user_id) on delete cascade
);
create index on public.course_enrollments (user_id);

-- ───────────────────────── Профили из auth.users ─────────────────────────

create function private.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, coalesce(new.email, ''))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

create trigger on_auth_user_synced after insert or update of email on auth.users
  for each row execute function private.sync_profile();

-- ───────────────────────── Проверки доступа ─────────────────────────
-- security definer, чтобы политики не зацикливались друг на друге.

create function private.is_school_member(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = (select auth.uid()) and m.is_active
  );
$$;

create function private.is_school_admin(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = (select auth.uid()) and m.is_active and m.role = 'admin'
  );
$$;

-- Админ школы, либо: активный участник + курс опубликован + курс назначен.
create function private.can_access_course(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course and (
      private.is_school_admin(c.school_id)
      or (
        c.is_published
        and private.is_school_member(c.school_id)
        and exists (
          select 1 from public.course_enrollments e
          where e.course_id = c.id and e.user_id = (select auth.uid())
        )
      )
    )
  );
$$;

create function private.can_access_module(p_module uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.modules m where m.id = p_module and private.can_access_course(m.course_id));
$$;

create function private.can_access_lesson(p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lessons l where l.id = p_lesson and private.can_access_module(l.module_id));
$$;

-- Первый сегмент пути в Storage = id школы.
create function private.is_admin_of_path(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then private.is_school_admin(split_part(p_name, '/', 1)::uuid)
    else false
  end;
$$;

-- Публичная «вывеска» школы для страницы входа: только поля бренда, только по точному slug.
create function public.get_school_public(p_slug text)
returns table (id uuid, slug text, name text, description text, promo_image_url text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.slug, s.name, s.description, s.promo_image_url from public.schools s where s.slug = p_slug;
$$;

-- ───────────────────────── RLS ─────────────────────────

alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.school_memberships enable row level security;
alter table public.courses enable row level security;
alter table public.modules enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_videos enable row level security;
alter table public.lesson_attachments enable row level security;
alter table public.course_enrollments enable row level security;

create policy schools_select on public.schools for select to authenticated
  using (private.is_school_member(id));
create policy schools_update on public.schools for update to authenticated
  using (private.is_school_admin(id)) with check (private.is_school_admin(id));

create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.school_memberships m
      where m.user_id = profiles.id and private.is_school_admin(m.school_id)
    )
  );

create policy memberships_select on public.school_memberships for select to authenticated
  using (user_id = (select auth.uid()) or private.is_school_admin(school_id));
-- Добавление участников только через Edge Function (service_role). Админ правит и удаляет только студентов.
create policy memberships_update on public.school_memberships for update to authenticated
  using (private.is_school_admin(school_id) and role = 'student')
  with check (private.is_school_admin(school_id) and role = 'student');
create policy memberships_delete on public.school_memberships for delete to authenticated
  using (private.is_school_admin(school_id) and role = 'student');

create policy courses_select on public.courses for select to authenticated
  using (private.is_school_admin(school_id) or private.can_access_course(id));
create policy courses_insert on public.courses for insert to authenticated
  with check (private.is_school_admin(school_id));
create policy courses_update on public.courses for update to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));
create policy courses_delete on public.courses for delete to authenticated
  using (private.is_school_admin(school_id));

create policy modules_select on public.modules for select to authenticated
  using (private.is_school_admin(school_id) or private.can_access_course(course_id));
create policy modules_write on public.modules for all to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));

create policy lessons_select on public.lessons for select to authenticated
  using (private.is_school_admin(school_id) or private.can_access_module(module_id));
create policy lessons_write on public.lessons for all to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));

create policy lesson_videos_admin on public.lesson_videos for all to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));

create policy attachments_select on public.lesson_attachments for select to authenticated
  using (private.is_school_admin(school_id) or private.can_access_lesson(lesson_id));
create policy attachments_write on public.lesson_attachments for all to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));

create policy enrollments_select on public.course_enrollments for select to authenticated
  using (user_id = (select auth.uid()) or private.is_school_admin(school_id));
create policy enrollments_insert on public.course_enrollments for insert to authenticated
  with check (private.is_school_admin(school_id));
create policy enrollments_delete on public.course_enrollments for delete to authenticated
  using (private.is_school_admin(school_id));

-- ───────────────────────── Права ролей ─────────────────────────

revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on
  public.courses, public.modules, public.lessons, public.lesson_videos, public.lesson_attachments
  to authenticated;
grant select on public.schools, public.profiles, public.school_memberships, public.course_enrollments to authenticated;
-- slug и id школы админ менять не может
grant update (name, description, promo_image_url) on public.schools to authenticated;
grant update (full_name, phone, is_active) on public.school_memberships to authenticated;
grant delete on public.school_memberships to authenticated;
grant insert, delete on public.course_enrollments to authenticated;
grant all on all tables in schema public to service_role;

grant usage on schema private to authenticated, service_role;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated, service_role;
revoke all on function public.get_school_public(text) from public;
grant execute on function public.get_school_public(text) to anon, authenticated, service_role;

-- ───────────────────────── Storage ─────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('school-assets', 'school-assets', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('lesson-files', 'lesson-files', false, 52428800, null),
  ('lesson-videos', 'lesson-videos', false, 524288000, array['video/mp4', 'video/webm'])
on conflict (id) do nothing;

-- Читать/писать объекты может только админ своей школы. Студентам ссылки подписывает Edge Function
-- lesson-media после проверки доступа: так студент не может сам выпустить ссылку на 10 лет.
-- (Бакет school-assets публичный: обложки отдаются по прямой ссылке без политики select.)
create policy uschool_admin_select on storage.objects for select to authenticated
  using (bucket_id in ('school-assets', 'lesson-files', 'lesson-videos') and private.is_admin_of_path(name));
create policy uschool_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('school-assets', 'lesson-files', 'lesson-videos') and private.is_admin_of_path(name));
create policy uschool_admin_update on storage.objects for update to authenticated
  using (bucket_id in ('school-assets', 'lesson-files', 'lesson-videos') and private.is_admin_of_path(name))
  with check (bucket_id in ('school-assets', 'lesson-files', 'lesson-videos') and private.is_admin_of_path(name));
create policy uschool_admin_delete on storage.objects for delete to authenticated
  using (bucket_id in ('school-assets', 'lesson-files', 'lesson-videos') and private.is_admin_of_path(name));
