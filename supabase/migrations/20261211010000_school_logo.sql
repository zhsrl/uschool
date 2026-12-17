-- Свой логотип школы. Пусто — интерфейс показывает логотип uschool.
alter table public.schools add column logo_url text;
grant update (logo_url) on public.schools to authenticated;

-- Логотип нужен и на странице входа, то есть без сессии. Тип результата меняется, поэтому функцию пересоздаём.
drop function public.get_school_public(text);
create function public.get_school_public(p_slug text)
returns table (id uuid, slug text, name text, description text, promo_image_url text, logo_url text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.slug, s.name, s.description, s.promo_image_url, s.logo_url from public.schools s where s.slug = p_slug;
$$;
revoke all on function public.get_school_public(text) from public;
grant execute on function public.get_school_public(text) to anon, authenticated, service_role;
