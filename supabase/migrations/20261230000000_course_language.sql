-- Язык курса: на нём оформляется сертификат. Существующие курсы получают русский.
alter table public.courses
  add column language text not null default 'ru' check (language in ('kk', 'ru', 'en', 'ar', 'zh', 'ko'));
