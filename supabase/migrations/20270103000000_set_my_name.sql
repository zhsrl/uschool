-- Участник школы сам меняет своё имя. Прямой update по-прежнему только у админа:
-- функция трогает одну колонку и только в своей строке.
create function public.set_my_name(p_school uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if not private.is_school_member(p_school) then
    raise exception 'нет доступа к школе' using errcode = '42501';
  end if;
  if length(v_name) not between 1 and 120 then
    raise exception 'имя: от 1 до 120 символов' using errcode = '23514';
  end if;
  update public.school_memberships set full_name = v_name
  where school_id = p_school and user_id = (select auth.uid());
end $$;

revoke all on function public.set_my_name(uuid, text) from public, anon;
grant execute on function public.set_my_name(uuid, text) to authenticated, service_role;
