-- Материалы урока — ссылки на облако (Google Drive, Яндекс Диск, Dropbox…): название, ссылка, тип.
-- Загруженные ранее файлы остаются как есть: у них url пустой, а storage_path заполнен.
alter table public.lesson_attachments
  add column url text,
  add column kind text not null default 'other' check (kind in ('document', 'video', 'image', 'other')),
  alter column storage_path drop not null,
  add constraint lesson_attachments_source check (
    num_nonnulls(url, storage_path) = 1
    and (url is null or (url ~ '^https://' and length(url) <= 2000))
  );
