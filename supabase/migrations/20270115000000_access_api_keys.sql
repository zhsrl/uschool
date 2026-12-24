-- API-ключи (вкладка «Подключение» в «Доступе») видит и ведёт не только админ, но и сотрудник с разделом «Доступ».
-- Ключ открывает access-webhook: выдачу доступа и создание студентов, поэтому он переживает увольнение автора,
-- пока его не отзовут.

drop policy school_api_keys_select on public.school_api_keys;
create policy school_api_keys_select on public.school_api_keys for select to authenticated
  using (private.has_permission(school_id, 'access'));

create or replace function public.create_api_key(p_school uuid, p_name text, p_source text, p_hash text, p_hint text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.has_permission(p_school, 'access') then
    raise exception 'Нет прав администратора' using errcode = '42501';
  end if;
  if p_source not in ('webhook', 'mcp') then
    raise exception 'Неизвестный источник' using errcode = '23514';
  end if;
  if (select count(*) from public.school_api_keys k where k.school_id = p_school and k.revoked_at is null) >= 10 then
    raise exception 'Слишком много ключей: отзовите ненужные (максимум 10)' using errcode = '23514';
  end if;
  insert into public.school_api_keys (school_id, name, source, key_hash, key_hint, created_by)
  values (p_school, btrim(p_name), p_source, p_hash, p_hint, (select auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.revoke_api_key(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
begin
  select k.school_id into v_school from public.school_api_keys k where k.id = p_id;
  if v_school is null or not private.has_permission(v_school, 'access') then
    raise exception 'Нет прав администратора' using errcode = '42501';
  end if;
  update public.school_api_keys set revoked_at = coalesce(revoked_at, now()) where id = p_id;
end $$;
