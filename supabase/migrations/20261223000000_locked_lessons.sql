-- Уроки, которые ещё не открылись по дате, студент видит в списке под замком.
-- Политики не меняются: сам урок, видео, материалы и упражнения по-прежнему закрыты.
-- Наружу отдаётся только то, что нужно для строки списка. Черновики не показываются.
create function public.locked_lessons(p_course uuid)
returns table (id uuid, module_id uuid, title text, sort_order integer, cover_url text, available_from timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.module_id, l.title, l.sort_order, l.cover_url, l.available_from
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where m.course_id = p_course
    and private.can_access_course(p_course)
    and l.is_published
    and l.available_from > now();
$$;

revoke all on function public.locked_lessons(uuid) from public, anon;
grant execute on function public.locked_lessons(uuid) to authenticated, service_role;
