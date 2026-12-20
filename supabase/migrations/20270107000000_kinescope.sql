-- Видео урока: только YouTube и Kinescope.
--   1) Загрузка в Supabase Storage и внешние ссылки (storage, external) убираются: Storage остаётся для файлов и картинок.
--   2) У каждой школы свой аккаунт Kinescope: токены и ID проекта лежат в school_kinescope.
--      Таблица закрыта для всех ролей, кроме service_role: токены читает и шифрует только Edge Function kinescope.

-- ───────────────────────── Прежние источники ─────────────────────────

delete from public.lesson_videos where video_storage_path is not null or video_url !~ '(youtube\.com|youtu\.be|youtube-nocookie\.com)';
update public.lessons set video_type = null, video_provider = null
  where video_provider is not null and id not in (select lesson_id from public.lesson_videos);

do $$
declare c record;
begin
  for c in
    select conrelid::regclass as tbl, conname from pg_constraint
    where contype = 'c'
      and ((conrelid = 'public.lessons'::regclass and pg_get_constraintdef(oid) ~ 'video_')
        or (conrelid = 'public.lesson_videos'::regclass))
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;

alter table public.lessons alter column video_provider type text using video_provider::text;
drop type public.video_provider;
create type public.video_provider as enum ('youtube', 'kinescope');
alter table public.lessons alter column video_provider type public.video_provider using video_provider::public.video_provider;
alter table public.lessons drop column video_type;
drop type public.video_type;

alter table public.lesson_videos drop column video_storage_path;
alter table public.lesson_videos
  add column kinescope_video_id text,
  add column kinescope_embed_url text,
  add column kinescope_status text;

alter table public.lesson_videos
  add check (video_url is null or video_url ~ '^https://'),
  add check (num_nonnulls(video_url, kinescope_video_id) = 1),
  add check (kinescope_video_id is null or kinescope_video_id ~ '^[A-Za-z0-9-]{8,64}$'),
  add check (kinescope_embed_url is null or kinescope_embed_url ~ '^https://kinescope\.io/'),
  -- статус есть только у видео Kinescope
  add check ((kinescope_video_id is null) = (kinescope_status is null)),
  add check (kinescope_status is null or kinescope_status in ('uploading', 'processing', 'ready', 'error'));
create unique index lesson_videos_kinescope_id on public.lesson_videos (kinescope_video_id) where kinescope_video_id is not null;

-- Провайдер урока и источник в lesson_videos согласованы: у YouTube ссылка, у Kinescope ID.
alter table public.lessons
  add check (video_provider is null or video_provider in ('youtube', 'kinescope'));

-- ───────────────────────── Настройки Kinescope школы ─────────────────────────

create table public.school_kinescope (
  school_id uuid primary key references public.schools (id) on delete cascade,
  -- ID проекта или папки, куда складываются видео школы
  project_id text check (project_id is null or project_id ~ '^[A-Za-z0-9-]{8,64}$'),
  -- токены зашифрованы (AES-GCM) ключом KINESCOPE_ENCRYPTION_KEY из секретов функций
  upload_token text,
  manage_token text,
  -- последние символы нужны только чтобы админ узнал, какой токен сохранён
  upload_token_hint text,
  manage_token_hint text,
  -- секрет в адресе вебхука: по нему вебхук находит школу
  webhook_secret text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  updated_at timestamptz not null default now()
);
alter table public.school_kinescope enable row level security;
revoke all on public.school_kinescope from public, anon, authenticated;
grant all on public.school_kinescope to service_role;
