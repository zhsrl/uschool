-- Короткий логотип: значок вкладки и шапка бокового меню. Пусто — остаётся то, что было.
alter table public.schools add column logo_short_url text;
grant update (logo_short_url) on public.schools to authenticated;

-- Значок вкладки нужен и без сессии. Тип результата меняется, поэтому функцию пересоздаём.
drop function public.get_school_public(text);
create function public.get_school_public(p_slug text)
returns table (id uuid, slug text, name text, description text, promo_image_url text, logo_url text, logo_short_url text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.slug, s.name, s.description, s.promo_image_url, s.logo_url, s.logo_short_url from public.schools s where s.slug = p_slug;
$$;
revoke all on function public.get_school_public(text) from public;
grant execute on function public.get_school_public(text) to anon, authenticated, service_role;
