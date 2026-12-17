-- Вход по коду из приложения-аутентификатора для super пока не нужен: достаточно email и пароля.

create or replace function public.require_super() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Нет доступа' using errcode = '42501';
  end if;
end $$;
