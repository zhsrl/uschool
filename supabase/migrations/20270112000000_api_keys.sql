-- API-ключи школы для внешней выдачи доступа (этап 6): Telegram-бот, CRM, MCP-агент.
--
-- Ключ — длинная случайная строка, которую один раз показывают админу при создании. В базе лежит только её SHA-256
-- (key_hash) и последние 4 символа для узнавания (key_hint): по базе ключ восстановить нельзя. Ключ привязан к одной
-- школе и ничего, кроме Edge Function access-webhook, не открывает. Отозванный ключ перестаёт работать сразу.
--
-- Токен генерирует сервер приложения, а не база: открытый ключ не должен проходить через SQL и журналы запросов.
-- Базе приходит только хеш.

create table public.school_api_keys (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  -- webhook — бот или CRM, mcp — ИИ-агент: источник попадает в строку доступа и журнал
  source text not null default 'webhook' check (source in ('webhook', 'mcp')),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  key_hint text not null check (length(key_hint) = 4),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index on public.school_api_keys (school_id, created_at desc);

alter table public.school_api_keys enable row level security;
create policy school_api_keys_select on public.school_api_keys for select to authenticated
  using (private.is_school_admin(school_id));

-- Админ читает список, но не хеш: колонка key_hash ему не выдаётся. Запрос должен перечислять колонки (не select *).
revoke all on public.school_api_keys from anon, authenticated;
grant select (id, school_id, name, source, key_hint, created_by, created_at, last_used_at, revoked_at)
  on public.school_api_keys to authenticated;
grant all on public.school_api_keys to service_role;

-- Создать ключ: хеш и подсказку считает приложение. Не больше 10 действующих ключей на школу.
create function public.create_api_key(p_school uuid, p_name text, p_source text, p_hash text, p_hint text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.is_school_admin(p_school) then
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

create function public.revoke_api_key(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
begin
  select k.school_id into v_school from public.school_api_keys k where k.id = p_id;
  if v_school is null or not private.is_school_admin(v_school) then
    raise exception 'Нет прав администратора' using errcode = '42501';
  end if;
  update public.school_api_keys set revoked_at = coalesce(revoked_at, now()) where id = p_id;
end $$;

-- Для Edge Function: по хешу вернуть школу и источник действующего ключа. Отзыв, блокировка школы — пусто.
-- Время последнего использования обновляется не чаще раза в минуту, чтобы поток запросов не писал в таблицу.
create function public.verify_api_key(p_hash text) returns table (school_id uuid, source text)
language plpgsql security definer set search_path = '' as $$
declare
  k record;
begin
  select * into k from public.school_api_keys a
  where a.key_hash = p_hash and a.revoked_at is null and not public.is_school_blocked(a.school_id);
  if not found then return; end if;
  if k.last_used_at is null or k.last_used_at < now() - interval '1 minute' then
    update public.school_api_keys set last_used_at = now() where id = k.id;
  end if;
  return query select k.school_id, k.source;
end $$;

revoke all on function public.create_api_key(uuid, text, text, text, text), public.revoke_api_key(uuid) from public, anon;
grant execute on function public.create_api_key(uuid, text, text, text, text), public.revoke_api_key(uuid) to authenticated, service_role;
revoke all on function public.verify_api_key(text) from public, anon, authenticated;
grant execute on function public.verify_api_key(text) to service_role;
