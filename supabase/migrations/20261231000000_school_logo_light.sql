-- Логотипы для светлого фона: светлая тема и сертификат. logo_url и logo_short_url остаются для тёмного.
alter table public.schools add column logo_light_url text;
alter table public.schools add column logo_short_light_url text;
grant update (logo_light_url, logo_short_light_url) on public.schools to authenticated;

-- Поставить логотип можно только с функциями Pro. Убрать — всегда.
create or replace function private.check_logo_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if ((new.logo_url is not null and new.logo_url is distinct from old.logo_url)
      or (new.logo_short_url is not null and new.logo_short_url is distinct from old.logo_short_url)
      or (new.logo_light_url is not null and new.logo_light_url is distinct from old.logo_light_url)
      or (new.logo_short_light_url is not null and new.logo_short_light_url is distinct from old.logo_short_light_url))
     and not private.has_pro(new.id) then
    raise exception 'Свой логотип доступен в тарифе Pro.' using errcode = 'US001';
  end if;
  return new;
end $$;
drop trigger schools_logo_plan on public.schools;
create trigger schools_logo_plan before update of logo_url, logo_short_url, logo_light_url, logo_short_light_url on public.schools
  for each row execute function private.check_logo_plan();

-- Состав колонок результата меняется, поэтому функцию пересоздаём.
drop function public.get_school_public(text);
create function public.get_school_public(p_slug text)
returns table (id uuid, slug text, name text, description text, promo_image_url text, logo_url text, logo_short_url text, logo_light_url text, logo_short_light_url text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.slug, s.name, s.description, s.promo_image_url,
    case when private.has_pro(s.id) then s.logo_url end,
    case when private.has_pro(s.id) then s.logo_short_url end,
    case when private.has_pro(s.id) then s.logo_light_url end,
    case when private.has_pro(s.id) then s.logo_short_light_url end
  from public.schools s where s.slug = p_slug;
$$;
revoke all on function public.get_school_public(text) from public;
grant execute on function public.get_school_public(text) to anon, authenticated, service_role;
